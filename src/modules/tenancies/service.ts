import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, type Viewer } from "@/lib/access";
import { hashPassword } from "@/lib/password";
import { monthKey, randomPassword } from "@/lib/utils";
import { toMinor } from "@/lib/money";
import { runInTransaction } from "@/lib/transaction";
import { UserModel } from "@/modules/auth/model";
import { ApartmentModel } from "@/modules/properties/model";
import { InvoiceModel } from "@/modules/billing/model";
import { writeAudit } from "@/modules/audit/service";
import { notifyAdmins } from "@/modules/notifications/service";
import * as repo from "./repository";
import { TenancyModel, TenantProfileModel } from "./model";
import { assignTenancySchema, endTenancySchema, updateChargesSchema, updateLeaseSchema } from "./schema";

/** Accepts the structured form (selected charge types) or the legacy "Name:Amount,..." string. */
function parseCharges(raw?: unknown) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter((charge) => charge && charge.name)
      .map((charge) => ({
        key: charge.key ? String(charge.key) : undefined,
        name: String(charge.name),
        amount: toMinor(Number(charge.amount || 0)),
        type: charge.type === "VARIABLE" ? ("VARIABLE" as const) : ("FIXED" as const),
      }));
  }
  return String(raw)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, amount] = line.split(":").map((v) => v?.trim());
      return { name: name || "Fee", amount: toMinor(Number(amount || 0)), type: "FIXED" as const };
    });
}

/** Rent in effect for a YYYY-MM period, replayed from baseRent + rentHistory. */
function rentAt(tenancy: any, month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const periodStart = new Date(Date.UTC(year, monthNumber - 1, 1));
  const history = [...(tenancy.rentHistory || [])].sort(
    (a: any, b: any) => new Date(a.effectiveFrom).getTime() - new Date(b.effectiveFrom).getTime()
  );
  let amount = tenancy.baseRent ?? tenancy.monthlyRent;
  for (const entry of history) {
    if (new Date(entry.effectiveFrom) <= periodStart) amount = entry.amount;
  }
  return amount;
}

/** Assigns a tenant to an apartment in a transaction: profile, login, tenancy, unit status, audit. */
export async function assignTenancy(actorId: string, input: unknown, viewer?: Viewer) {
  const data = assignTenancySchema.parse(input);
  await connectDB();

  const apartment = await ApartmentModel.findById(data.apartmentId).lean();
  if (!apartment || (apartment as any).isArchived) throw new AppError("Apartment not found", 404, "NOT_FOUND");
  // Cross-admin isolation: an admin may only assign tenants to their own units.
  if (viewer) assertOwner(viewer, (apartment as any).ownerId);
  const ownerId: string | undefined = (apartment as any).ownerId ? String((apartment as any).ownerId) : viewer?.sub;
  const active = await repo.getActiveTenancyForApartment(data.apartmentId);
  if (active) throw new AppError("Apartment already has an active tenancy", 409, "ALREADY_OCCUPIED");
  // Charges configured on the apartment carry over to the tenancy; House Rent becomes the rent.
  const apartmentCharges: any[] = (apartment as any).chargeTemplate || [];
  const houseRent =
    apartmentCharges.find((charge) => charge.key === "HOUSE_RENT")?.amount ??
    ((apartment as any).defaultRent || toMinor(data.monthlyRent || 0));
  const extraCharges = apartmentCharges.filter((charge) => charge.key !== "HOUSE_RENT");

  const generatedPassword = randomPassword(12);
  const passwordHash = await hashPassword(generatedPassword);

  return runInTransaction(async (session: ClientSession | undefined) => {
    let profileQuery = TenantProfileModel.findOne({ phone: data.phone.trim() });
    if (session) profileQuery = profileQuery.session(session);
    let profile = await profileQuery.lean();
    const profileData = {
      ownerId,
      fullName: data.fullName,
      phone: data.phone.trim(),
      email: data.email || undefined,
      nationalId: data.nationalId || undefined,
      address: data.address || undefined,
      occupation: data.occupation || undefined,
      familyMembers: data.familyMembers,
      emergencyContact: {
        name: data.emergencyName || undefined,
        phone: data.emergencyPhone || undefined,
        relation: data.emergencyRelation || undefined,
      },
      notes: data.notes || undefined,
    };
    if (!profile) {
      profile = await repo.createTenantProfile(profileData, session);
    } else {
      await TenantProfileModel.findByIdAndUpdate(profile._id, profileData, { session });
    }

    let userQuery = UserModel.findOne({ phone: data.phone.trim() });
    if (session) userQuery = userQuery.session(session);
    let user = await userQuery;
    if (user) {
      // Returning tenant: rotate credentials and bump tokenVersion to invalidate all old sessions.
      user.passwordHash = passwordHash;
      user.mustChangePassword = true;
      user.isActive = true;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      user.tenantProfileId = profile._id as any;
      await user.save({ session });
    } else {
      const created = await UserModel.create([{
        role: "TENANT",
        name: data.fullName,
        phone: data.phone.trim(),
        email: data.email || undefined,
        passwordHash,
        mustChangePassword: true,
        isActive: true,
        tokenVersion: 0,
        tenantProfileId: profile._id,
      }], { session });
      user = created[0];
    }

    let createdTenancies: any;
    try {
      createdTenancies = await TenancyModel.create([{
        ownerId,
        apartmentId: data.apartmentId,
        tenantProfileId: profile._id,
        userId: user._id,
        startDate: new Date(data.startDate),
        leaseEndDate: data.leaseEndDate ? new Date(data.leaseEndDate) : undefined,
        status: "ACTIVE",
        monthlyRent: houseRent,
        baseRent: houseRent,
        deposit: toMinor(data.deposit),
        chargeTemplate: apartmentCharges.length ? extraCharges : parseCharges(data.charges),
        billingDay: data.billingDay,
        dueDay: data.dueDay,
        document: data.document ? { ...data.document, uploadedAt: new Date() } : undefined,
      }], { session });
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new AppError("That phone number already has an active tenancy", 409, "TENANT_ALREADY_ACTIVE");
      }
      throw error;
    }
    const tenancy = createdTenancies[0];

    await repo.setApartmentStatus(data.apartmentId, "OCCUPIED", session);
    await repo.setUserActiveTenancy(String(user._id), String(tenancy._id), true, session);

    await writeAudit({
      ownerId,
      actorId,
      action: "tenancy.assign",
      entityType: "Tenancy",
      entityId: String(tenancy._id),
      after: { apartmentId: data.apartmentId, tenantProfileId: String(profile._id), monthlyRent: houseRent },
    }, session);

    return { tenancyId: String(tenancy._id), userPhone: data.phone.trim(), generatedPassword };
  }).then(async (result) => {
    await notifyAdmins({
      ownerId,
      type: "TENANCY_ASSIGNED",
      title: "Tenant assigned",
      body: `${data.fullName} was assigned to ${(apartment as any).unitCode}.`,
      link: `/admin/tenants/${result.tenancyId}`,
    });
    return result;
  });
}

/** Ends a tenancy in a transaction, revokes portal access, frees the apartment, keeps history. */
export async function endTenancy(actorId: string, input: unknown, viewer?: Viewer) {
  const data = endTenancySchema.parse(input);
  await connectDB();
  let notifiedOwnerId: string | undefined;

  return runInTransaction(async (session: ClientSession | undefined) => {
    let tenancyQuery = TenancyModel.findById(data.tenancyId);
    if (session) tenancyQuery = tenancyQuery.session(session);
    const tenancy = await tenancyQuery;
    if (!tenancy || tenancy.status !== "ACTIVE") throw new AppError("Active tenancy not found", 404, "NOT_FOUND");
    if (viewer) assertOwner(viewer, (tenancy as any).ownerId);
    const ownerId = (tenancy as any).ownerId ? String((tenancy as any).ownerId) : viewer?.sub;
    notifiedOwnerId = ownerId;
    const before = { status: tenancy.status, endDate: tenancy.endDate };

    tenancy.status = "ENDED";
    tenancy.endDate = new Date(data.endDate);
    tenancy.endReason = data.endReason || undefined;
    tenancy.settlement = {
      depositRefund: toMinor(data.depositRefund),
      deductions: toMinor(data.deductions),
      settledAt: new Date(),
      settledBy: actorId,
    };
    await tenancy.save({ session });

    await repo.setApartmentStatus(String(tenancy.apartmentId), "VACANT", session);
    await repo.setUserActiveTenancy(String(tenancy.userId), null, false, session);
    // Rotate the apartment access password so the departing tenant's credentials stop working.
    await ApartmentModel.updateOne(
      { _id: tenancy.apartmentId },
      { $set: { accessPasswordHash: await hashPassword(randomPassword(16)), accessUpdatedAt: new Date() } },
      session ? { session } : {}
    );
    await writeAudit({ ownerId, actorId, action: "tenancy.end", entityType: "Tenancy", entityId: String(tenancy._id), before, after: tenancy.toObject() }, session);
    return { tenancyId: String(tenancy._id), userId: String(tenancy.userId) };
  }).then(async (result) => {
    await notifyAdmins({ ownerId: notifiedOwnerId, type: "TENANCY_ENDED", title: "Tenancy ended", body: `Tenancy ${result.tenancyId.slice(-6)} ended. Portal access revoked.`, link: `/admin/tenants/${result.tenancyId}` });
    return result;
  });
}

/** Schedules a rent increase/decrease from a month without rewriting historical invoices. */
export async function updateLease(actorId: string, input: unknown, viewer?: Viewer) {
  const data = updateLeaseSchema.parse(input);
  await connectDB();
  const tenancy: any = await TenancyModel.findById(data.tenancyId);
  if (!tenancy || tenancy.status !== "ACTIVE") throw new AppError("Active tenancy not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, tenancy.ownerId);

  const effectiveFrom = new Date(`${data.effectiveMonth}-01T00:00:00`);
  // Never silently change a month that already has an issued, paid or overdue bill.
  const conflict: any = await InvoiceModel.findOne({
    tenancyId: tenancy._id,
    period: { $gte: data.effectiveMonth },
    status: { $ne: "DRAFT" },
  })
    .sort({ period: 1 })
    .lean();
  if (conflict) {
    throw new AppError(
      `Rent for ${conflict.period} is already billed (${conflict.status}). Issued bills never change - choose a later month.`,
      409,
      "ALREADY_BILLED"
    );
  }

  const oldAmount = rentAt(tenancy, data.effectiveMonth);
  const delta = data.mode === "PERCENT" ? Math.round((oldAmount * data.value) / 100) : Math.round(data.value * 100);
  const newAmount = Math.max(0, oldAmount + delta);
  if (newAmount === oldAmount) throw new AppError("The new rent equals the current rent for that month", 400, "NO_CHANGE");

  if (tenancy.baseRent === undefined || tenancy.baseRent === null) tenancy.baseRent = tenancy.monthlyRent;
  tenancy.rentHistory = [
    ...(tenancy.rentHistory || []),
    {
      amount: newAmount,
      effectiveFrom,
      note: data.note || undefined,
      oldAmount,
      newAmount,
      mode: data.mode,
      changedBy: actorId,
      changedAt: new Date(),
    },
  ];
  // "Current rent" reflects what applies today; a future change only shows in the history.
  tenancy.monthlyRent = rentAt(tenancy, monthKey(new Date()));
  await tenancy.save();
  await writeAudit({
    actorId,
    action: "tenancy.update_lease",
    entityType: "Tenancy",
    entityId: String(tenancy._id),
    before: { rent: oldAmount },
    after: { rent: newAmount, effectiveMonth: data.effectiveMonth, mode: data.mode, note: data.note },
  });
  return { tenancyId: String(tenancy._id), oldAmount, newAmount, effectiveMonth: data.effectiveMonth };
}

/** Schedules a recurring-charge change from a month. Issued bills are never rewritten. */
export async function updateCharges(actorId: string, input: unknown, viewer?: Viewer) {
  const data = updateChargesSchema.parse(input);
  await connectDB();
  const tenancy: any = await TenancyModel.findById(data.tenancyId);
  if (!tenancy || tenancy.status !== "ACTIVE") throw new AppError("Active tenancy not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, tenancy.ownerId);

  const effectiveFrom = new Date(`${data.effectiveMonth}-01T00:00:00`);
  const conflict: any = await InvoiceModel.findOne({
    tenancyId: tenancy._id,
    period: { $gte: data.effectiveMonth },
    status: { $ne: "DRAFT" },
  })
    .sort({ period: 1 })
    .lean();
  if (conflict) {
    throw new AppError(
      `The bill for ${conflict.period} already exists (${conflict.status}). Issued bills never change - choose a later month.`,
      409,
      "ALREADY_BILLED"
    );
  }

  const charges = data.charges.map((charge) => ({
    key: charge.key,
    name: charge.name,
    amount: toMinor(charge.amount),
    type: charge.type,
  }));
  tenancy.chargeHistory = [
    ...(tenancy.chargeHistory || []),
    { charges, effectiveFrom, changedBy: actorId, changedAt: new Date(), note: data.note || undefined },
  ];
  // Future changes only live in the history until their month arrives.
  if (effectiveFrom <= new Date()) tenancy.chargeTemplate = charges;
  await tenancy.save();
  await writeAudit({
    actorId,
    action: "tenancy.update_charges",
    entityType: "Tenancy",
    entityId: String(tenancy._id),
    after: { effectiveMonth: data.effectiveMonth, charges: charges.map((charge) => ({ name: charge.name, amount: charge.amount })) },
  });
  return { tenancyId: String(tenancy._id), effectiveMonth: data.effectiveMonth };
}

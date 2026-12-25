import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, type Viewer } from "@/lib/access";
import { setUserPassword } from "@/modules/auth/service";
import { decryptSecret } from "@/lib/secrets";
import { revokeAllMobileRefreshTokens } from "@/modules/mobile-auth/service";
import { monthKey, randomPassword } from "@/lib/utils";
import { toMinor } from "@/lib/money";
import { runInTransaction } from "@/lib/transaction";
import { UserModel } from "@/modules/auth/model";
import { ApartmentModel } from "@/modules/properties/model";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { chargesForPeriod, generateMissingInvoicesForTenancy, rentForPeriod } from "@/modules/billing/service";
import { getTenancyStatement } from "@/modules/payments/service";
import { writeAudit } from "@/modules/audit/service";
import { notifyAdmins } from "@/modules/notifications/service";
import * as repo from "./repository";
import { TenancyModel, TenantProfileModel } from "./model";
import { assignTenancySchema, endTenancySchema, updateChargesSchema, updateLeaseSchema, updateTenantProfileSchema } from "./schema";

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
  // One rent per apartment per month: the requested months must not overlap any
  // previous (ended) tenancy of this apartment, even when backdated.
  const requestedStartMonth = monthKey(new Date(data.startDate));
  const requestedEndMonth = data.leaseEndDate ? monthKey(new Date(data.leaseEndDate)) : "9999-12";
  const previousTenancies = await TenancyModel.find({ apartmentId: data.apartmentId, status: "ENDED" })
    .select("startDate endDate leaseEndDate")
    .lean();
  const overlapsPrevious = previousTenancies.some((previous: any) => {
    const previousStartMonth = monthKey(new Date(previous.startDate));
    const previousEndMonth = monthKey(new Date(previous.endDate ?? previous.leaseEndDate ?? previous.startDate));
    return requestedStartMonth <= previousEndMonth && previousStartMonth <= requestedEndMonth;
  });
  if (overlapsPrevious) {
    throw new AppError(
      "This apartment was already rented in the selected month. Choose a start date after the previous tenancy ended.",
      409,
      "ALREADY_RENTED_THIS_MONTH"
    );
  }
  // Charges configured on the apartment carry over to the tenancy; House Rent becomes the rent.
  const apartmentCharges: any[] = (apartment as any).chargeTemplate || [];
  const houseRent =
    apartmentCharges.find((charge) => charge.key === "HOUSE_RENT")?.amount ??
    ((apartment as any).defaultRent || toMinor(data.monthlyRent || 0));
  const extraCharges = apartmentCharges.filter((charge) => charge.key !== "HOUSE_RENT");

  const generatedPassword = randomPassword(12);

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
      await setUserPassword(user, generatedPassword);
      user.mustChangePassword = true;
      user.isActive = true;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      user.tenantProfileId = profile._id as any;
      await user.save({ session });
    } else {
      const newUser = new UserModel({
        role: "TENANT",
        name: data.fullName,
        phone: data.phone.trim(),
        email: data.email || undefined,
        mustChangePassword: true,
        isActive: true,
        tokenVersion: 0,
        tenantProfileId: profile._id,
      });
      await setUserPassword(newUser, generatedPassword);
      await newUser.save({ session });
      user = newUser;
    }

    const uploadedAt = new Date();
    const documents = (data.documents ?? (data.document ? [data.document] : [])).map((doc) => ({ ...doc, uploadedAt }));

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
        documents,
        document: documents[0],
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
    try {
      await generateMissingInvoicesForTenancy(result.tenancyId);
    } catch (error) {
      console.error("[tenancy] missing-invoice backfill failed", error);
    }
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

/** Updates only the tenant's personal details (profile + login identity), never rent or charges. */
export async function updateTenantProfile(actorId: string, input: unknown, viewer?: Viewer) {
  const data = updateTenantProfileSchema.parse(input);
  await connectDB();
  const tenancy = await TenancyModel.findById(data.tenancyId);
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, tenancy.ownerId);
  const ownerId = tenancy.ownerId ? String(tenancy.ownerId) : viewer?.sub;
  const phone = data.phone.trim();

  // Phone is the login ID: it must stay unique across users and tenant profiles.
  const userClash = await UserModel.findOne({ phone, _id: { $ne: tenancy.userId } }).select("_id").lean();
  if (userClash) throw new AppError("Another user already uses this phone number", 409, "PHONE_IN_USE");

  let profile = tenancy.tenantProfileId ? await TenantProfileModel.findById(tenancy.tenantProfileId) : null;
  if (profile) {
    const profileClash = await TenantProfileModel.findOne({ phone, _id: { $ne: profile._id } }).select("_id").lean();
    if (profileClash) throw new AppError("Another tenant profile already uses this phone number", 409, "PHONE_IN_USE");
  }

  const profileData = {
    ownerId: tenancy.ownerId,
    fullName: data.fullName,
    phone,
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
    profile = await TenantProfileModel.create(profileData);
    tenancy.tenantProfileId = profile._id;
    await tenancy.save();
  } else {
    Object.assign(profile, profileData);
    await profile.save();
  }

  const tenantUser = tenancy.userId ? await UserModel.findById(tenancy.userId) : null;
  if (tenantUser) {
    const phoneChanged = tenantUser.phone !== phone;
    tenantUser.name = data.fullName;
    tenantUser.phone = phone;
    tenantUser.email = data.email || undefined;
    // A changed login ID must end existing sessions so the tenant signs in with the new number.
    if (phoneChanged) tenantUser.tokenVersion = (tenantUser.tokenVersion ?? 0) + 1;
    await tenantUser.save();
  }

  await writeAudit({
    ownerId,
    actorId,
    action: "tenant_profile.update",
    entityType: "TenantProfile",
    entityId: String(profile._id),
    after: { tenancyId: String(tenancy._id), fullName: data.fullName, phone },
  });
  return { tenancyId: String(tenancy._id), tenantProfileId: String(profile._id) };
}

/** Activates/deactivates a tenant login without touching the tenancy or its history. */
export async function setTenantAccess(actorId: string, tenancyId: string, active: boolean, viewer?: Viewer) {
  await connectDB();
  const tenancy: any = await TenancyModel.findById(tenancyId).lean();
  if (!tenancy) throw new AppError("Tenant not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, tenancy.ownerId);
  const ownerId = tenancy.ownerId ? String(tenancy.ownerId) : viewer?.sub;

  return runInTransaction(async (session) => {
    const user: any = await UserModel.findById(tenancy.userId).session(session ?? null);
    if (!user) throw new AppError("Tenant user not found", 404, "NOT_FOUND");
    user.isActive = active;
    if (!active) {
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      await revokeAllMobileRefreshTokens(String(user._id), session);
    }
    await user.save({ session });
    await writeAudit(
      { ownerId, actorId, action: active ? "tenant.activate" : "tenant.deactivate", entityType: "User", entityId: String(user._id), after: { isActive: active, tenancyId } },
      session
    );
    return { userId: String(user._id), isActive: active };
  }, { lockKey: tenancyId });
}

/** Admin reset: new temporary password (visible copy updated), forces change, kills old sessions. Never returns the password. */
export async function resetTenantPassword(actorId: string, tenancyId: string, viewer?: Viewer) {
  await connectDB();
  const tenancy: any = await TenancyModel.findById(tenancyId).lean();
  if (!tenancy) throw new AppError("Tenant not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, tenancy.ownerId);
  const ownerId = tenancy.ownerId ? String(tenancy.ownerId) : viewer?.sub;
  const temporaryPassword = randomPassword(12);

  return runInTransaction(async (session) => {
    const user: any = await UserModel.findById(tenancy.userId).session(session ?? null);
    if (!user) throw new AppError("Tenant user not found", 404, "NOT_FOUND");
    await setUserPassword(user, temporaryPassword);
    user.mustChangePassword = true;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await revokeAllMobileRefreshTokens(String(user._id), session);
    await user.save({ session });
    await writeAudit(
      { ownerId, actorId, action: "tenant_password.reset", entityType: "User", entityId: String(user._id), after: { tenancyId } },
      session
    );
    return { userId: String(user._id) };
  }, { lockKey: tenancyId });
}

/** Decrypts the tenant's current password for an authorized admin. Audited; the password is never logged. */
export async function revealTenantPassword(
  actorId: string,
  tenancyId: string,
  intent: "view" | "copy",
  viewer?: Viewer
): Promise<{ available: boolean; password?: string }> {
  await connectDB();
  if (viewer?.role === "TENANT") throw new AppError("Forbidden", 403, "FORBIDDEN");
  const tenancy: any = await TenancyModel.findById(tenancyId).lean();
  if (!tenancy) throw new AppError("Tenant not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, tenancy.ownerId);
  const user: any = await UserModel.findById(tenancy.userId).select("passwordEncrypted").lean();
  if (!user) throw new AppError("Tenant user not found", 404, "NOT_FOUND");

  await writeAudit({
    ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
    actorId,
    action: `tenant_password.${intent}`,
    entityType: "User",
    entityId: String(user._id),
    after: { tenancyId },
  });
  const password = user.passwordEncrypted ? decryptSecret(user.passwordEncrypted) : "";
  return password ? { available: true, password } : { available: false };
}

/** Manager (workspace owner) contact for a tenancy, for tenant-facing screens. */
export async function getManagerContactForTenancy(
  tenancy: { ownerId?: unknown } | null | undefined
): Promise<{ name: string; phone: string; email: string } | null> {
  if (!tenancy?.ownerId) return null;
  await connectDB();
  const manager: any = await UserModel.findById(String(tenancy.ownerId)).select("name phone email").lean();
  if (!manager) return null;
  return { name: manager.name || "", phone: manager.phone || "", email: manager.email || "" };
}

/**
 * Shared tenant-dashboard aggregate used by web and mobile so both show the
 * same figures: statement summary, rent+charges for the current period,
 * pending payments, open-invoice due totals, and recent invoices.
 */
export async function getTenantDashboard(tenancyId: string, viewer?: Viewer & { tenancyId?: string }) {
  await connectDB();
  const tenancy: any = await TenancyModel.findById(tenancyId).lean();
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  if (viewer?.role === "TENANT" && String(tenancy._id) !== viewer.tenancyId) {
    throw new AppError("Forbidden", 403, "FORBIDDEN");
  }
  if (viewer && viewer.role !== "TENANT") assertOwner(viewer, tenancy.ownerId);

  const statement = await getTenancyStatement(tenancyId, viewer);
  const period = monthKey(new Date());
  const pending = await PaymentModel.find({ tenancyId, status: "PENDING_CONFIRMATION" }).select("amount").lean();
  const openMonths = statement.months
    .filter((month) => month.balance > 0 && ["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(month.status))
    .sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime());
  const lastConfirmed: any = await PaymentModel.findOne({ tenancyId, status: "CONFIRMED" })
    .sort({ paidAt: -1 })
    .select("paidAt amount")
    .lean();

  return {
    summary: statement.summary,
    rent: rentForPeriod(tenancy, period),
    charges: chargesForPeriod(tenancy, period).map((charge: any) => ({
      name: charge.name,
      amount: charge.amount || 0,
      type: charge.type || "FIXED",
    })),
    pendingCount: pending.length,
    pendingAmount: pending.reduce((sum: number, payment: any) => sum + (payment.amount || 0), 0),
    totalDue: openMonths.reduce((sum, month) => sum + month.balance, 0),
    nextDueDate: openMonths[0]?.dueDate ?? null,
    nextDueAmount: openMonths[0]?.balance ?? 0,
    unpaidMonths: openMonths.length,
    lastPaymentAt: lastConfirmed?.paidAt ?? statement.summary.lastPaymentAt ?? null,
    lastPaymentAmount: lastConfirmed?.amount ?? 0,
    recentInvoices: [...statement.months]
      .slice(-5)
      .reverse()
      .map((month) => ({
        invoiceId: month.invoiceId,
        period: month.period,
        status: month.status,
        total: month.billed,
        balance: month.balance,
        dueDate: month.dueDate ?? null,
      })),
  };
}

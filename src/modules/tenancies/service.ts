import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, type Viewer } from "@/lib/access";
import { hashPassword } from "@/lib/password";
import { randomPassword } from "@/lib/utils";
import { toMinor } from "@/lib/money";
import { runInTransaction } from "@/lib/transaction";
import { UserModel } from "@/modules/auth/model";
import { ApartmentModel } from "@/modules/properties/model";
import { writeAudit } from "@/modules/audit/service";
import { notifyAdmins } from "@/modules/notifications/service";
import * as repo from "./repository";
import { TenancyModel, TenantProfileModel } from "./model";
import { assignTenancySchema, endTenancySchema, updateLeaseSchema } from "./schema";

function parseCharges(raw?: string) {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, amount] = line.split(":").map((v) => v?.trim());
      return { name: name || "Fee", amount: toMinor(Number(amount || 0)), type: "FIXED" as const };
    });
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
        monthlyRent: toMinor(data.monthlyRent),
        baseRent: toMinor(data.monthlyRent),
        deposit: toMinor(data.deposit),
        chargeTemplate: parseCharges(data.charges),
        billingDay: data.billingDay,
        dueDay: data.dueDay,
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
      after: { apartmentId: data.apartmentId, tenantProfileId: String(profile._id), monthlyRent: toMinor(data.monthlyRent) },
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
    await writeAudit({ ownerId, actorId, action: "tenancy.end", entityType: "Tenancy", entityId: String(tenancy._id), before, after: tenancy.toObject() }, session);
    return { tenancyId: String(tenancy._id), userId: String(tenancy.userId) };
  }).then(async (result) => {
    await notifyAdmins({ ownerId: notifiedOwnerId, type: "TENANCY_ENDED", title: "Tenancy ended", body: `Tenancy ${result.tenancyId.slice(-6)} ended. Portal access revoked.`, link: `/admin/tenants/${result.tenancyId}` });
    return result;
  });
}

/** Schedules a future rent change without rewriting historical invoices. */
export async function updateLease(actorId: string, input: unknown, viewer?: Viewer) {
  const data = updateLeaseSchema.parse(input);
  await connectDB();
  const tenancy = await TenancyModel.findById(data.tenancyId);
  if (!tenancy || tenancy.status !== "ACTIVE") throw new AppError("Active tenancy not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, (tenancy as any).ownerId);
  const before = { monthlyRent: tenancy.monthlyRent };
  tenancy.monthlyRent = toMinor(data.monthlyRent);
  tenancy.rentHistory = [
    ...(tenancy.rentHistory || []),
    { amount: toMinor(data.monthlyRent), effectiveFrom: new Date(data.effectiveFrom), note: data.note || undefined },
  ];
  tenancy.set("rentEffectiveFrom", new Date(data.effectiveFrom));
  await tenancy.save();
  await writeAudit({ actorId, action: "tenancy.update_lease", entityType: "Tenancy", entityId: String(tenancy._id), before, after: { monthlyRent: tenancy.monthlyRent, effectiveFrom: data.effectiveFrom, note: data.note } });
  return { tenancyId: String(tenancy._id) };
}

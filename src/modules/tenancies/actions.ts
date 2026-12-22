"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { assignTenancy, endTenancy, updateLease } from "./service";

export async function assignTenancyAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const charges = formData.getAll("charge").join(",") || "";
    const result = await assignTenancy(session.sub, {
      apartmentId: formData.get("apartmentId"),
      fullName: formData.get("fullName"),
      phone: formData.get("phone"),
      email: formData.get("email") || "",
      nationalId: formData.get("nationalId") || "",
      address: formData.get("address") || "",
      occupation: formData.get("occupation") || "",
      familyMembers: formData.get("familyMembers") || 1,
      emergencyName: formData.get("emergencyName") || "",
      emergencyPhone: formData.get("emergencyPhone") || "",
      emergencyRelation: formData.get("emergencyRelation") || "",
      notes: formData.get("notes") || "",
      startDate: formData.get("startDate"),
      leaseEndDate: formData.get("leaseEndDate") || "",
      monthlyRent: formData.get("monthlyRent"),
      deposit: formData.get("deposit") || 0,
      billingDay: formData.get("billingDay") || 1,
      dueDay: formData.get("dueDay") || 10,
      charges: formData.get("charges") || "",
    }, session);
    revalidatePath("/admin/tenants");
    revalidatePath("/admin/properties");
    return ok(result, "Tenancy assigned. Share the generated password with the tenant (shown once).");
  } catch (err) {
    return actionError(err);
  }
}

export async function endTenancyAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const result = await endTenancy(session.sub, {
      tenancyId: formData.get("tenancyId"),
      endDate: formData.get("endDate"),
      endReason: formData.get("endReason") || "",
      depositRefund: formData.get("depositRefund") || 0,
      deductions: formData.get("deductions") || 0,
    }, session);
    revalidatePath("/admin/tenants");
    revalidatePath("/admin/properties");
    return ok(result, "Tenancy ended and portal access revoked.");
  } catch (err) {
    return actionError(err);
  }
}

export async function updateLeaseAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const result = await updateLease(session.sub, {
      tenancyId: formData.get("tenancyId"),
      monthlyRent: formData.get("monthlyRent"),
      effectiveFrom: formData.get("effectiveFrom"),
      note: formData.get("note") || "",
    }, session);
    revalidatePath("/admin/tenants");
    return ok(result, "Lease terms updated from the effective date.");
  } catch (err) {
    return actionError(err);
  }
}

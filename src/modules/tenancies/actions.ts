"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { saveUpload } from "@/lib/uploads";
import { assignTenancy, endTenancy, updateCharges, updateLease } from "./service";

export async function assignTenancyAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const file = formData.get("document");
    let document: { url: string; name: string } | undefined;
    if (file instanceof File && file.size > 0) {
      const saved = await saveUpload(file, "tenancies", { allowed: ["application/pdf"] });
      document = { url: saved.url, name: file.name || saved.name };
    }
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
      deposit: formData.get("deposit") || 0,
      billingDay: formData.get("billingDay") || 1,
      dueDay: formData.get("dueDay") || 10,
      document,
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
      mode: formData.get("mode") || "FIXED",
      value: formData.get("value"),
      effectiveMonth: formData.get("effectiveMonth"),
      note: formData.get("note") || "",
    }, session);
    revalidatePath("/admin/tenants");
    return ok(result, "Rent updated. Issued bills were left untouched.");
  } catch (err) {
    return actionError(err);
  }
}

export async function updateChargesAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const charges = formData.getAll("chargeKey").map(String).map((key) => ({
      key,
      name: String(formData.get(`chargeName_${key}`) || key),
      type: String(formData.get(`chargeKind_${key}`) || "FIXED"),
      amount: Number(formData.get(`chargeAmount_${key}`) || 0),
    }));
    const result = await updateCharges(session.sub, {
      tenancyId: formData.get("tenancyId"),
      effectiveMonth: formData.get("effectiveMonth"),
      note: formData.get("note") || "",
      charges,
    }, session);
    revalidatePath("/admin/tenants");
    return ok(result, "Charges scheduled for the selected month.");
  } catch (err) {
    return actionError(err);
  }
}

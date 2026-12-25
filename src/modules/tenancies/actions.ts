"use server";

import { revalidatePath } from "next/cache";
import { actionError, AppError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { saveUpload } from "@/lib/uploads";
import { assignTenancy, endTenancy, resetTenantPassword, setTenantAccess, updateCharges, updateLease, updateTenantProfile } from "./service";
import {
  MAX_TENANT_DOCUMENTS,
  MAX_TENANT_DOCUMENT_TOTAL_BYTES,
  TENANT_DOCUMENT_TYPES,
} from "./document-upload";

export async function assignTenancyAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const legacyDocument = formData.get("document");
    const files = [...formData.getAll("documents"), ...(legacyDocument ? [legacyDocument] : [])].filter(
      (entry): entry is File => entry instanceof File && entry.size > 0
    );
    if (files.length > MAX_TENANT_DOCUMENTS) {
      throw new AppError(`You can upload up to ${MAX_TENANT_DOCUMENTS} files.`, 400, "TOO_MANY_FILES");
    }
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > MAX_TENANT_DOCUMENT_TOTAL_BYTES) {
      throw new AppError("Total upload size must be 10 MB or less.", 400, "FILE_TOO_LARGE");
    }
    const allowedTypes: string[] = [...TENANT_DOCUMENT_TYPES];
    const unsupported = files.find((file) => !allowedTypes.includes(file.type));
    if (unsupported) {
      throw new AppError(
        `"${unsupported.name}" is not a supported file type. Use PDF, PNG, JPG, WebP or GIF.`,
        400,
        "BAD_FILE_TYPE"
      );
    }
    const documents = await Promise.all(
      files.map(async (file) => {
        const saved = await saveUpload(file, "tenancies", {
          allowed: allowedTypes,
          maxBytes: MAX_TENANT_DOCUMENT_TOTAL_BYTES,
        });
        return { url: saved.url, name: file.name || saved.name, type: saved.type, size: saved.size };
      })
    );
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
      documents,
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

export async function updateTenantProfileAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const tenancyId = String(formData.get("tenancyId") || "");
    const result = await updateTenantProfile(session.sub, {
      tenancyId,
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
    }, session);
    revalidatePath(`/admin/tenants/${tenancyId}`);
    revalidatePath("/admin/tenants");
    revalidatePath("/admin/properties");
    return ok(result, "Tenant details updated.");
  } catch (err) {
    return actionError(err);
  }
}

export async function setTenantActiveAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const tenancyId = String(formData.get("tenancyId") || "");
    const active = String(formData.get("active") || "") === "true";
    const result = await setTenantAccess(session.sub, tenancyId, active, session);
    revalidatePath(`/admin/tenants/${tenancyId}`);
    revalidatePath("/admin/tenants");
    return ok(result, active ? "Tenant activated." : "Tenant deactivated. Existing sessions have ended.");
  } catch (err) {
    return actionError(err);
  }
}

export async function resetTenantPasswordAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const tenancyId = String(formData.get("tenancyId") || "");
    const result = await resetTenantPassword(session.sub, tenancyId, session);
    revalidatePath(`/admin/tenants/${tenancyId}`);
    return ok(result, "Temporary password set. The tenant must change it on next login — use Show/Copy to view it.");
  } catch (err) {
    return actionError(err);
  }
}

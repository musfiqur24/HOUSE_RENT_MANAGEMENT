"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireRole } from "@/lib/rbac";
import { createAdmin, resetAdminPassword, setAdminActive } from "./service";

async function requireSuperAdmin() {
  const session = await getCurrentUser();
  requireRole(session, ["SUPER_ADMIN"]);
  return session;
}

export async function createAdminAction(_prev: unknown, formData: FormData) {
  try {
    const session = await requireSuperAdmin();
    const result = await createAdmin(session.sub, {
      name: formData.get("name"),
      phone: formData.get("phone"),
      email: formData.get("email") || "",
      password: formData.get("password"),
    });
    revalidatePath("/admin/admins");
    revalidatePath("/admin/reports");
    return ok(result, "Admin created. Share the temporary password; they must change it at first login.");
  } catch (err) {
    return actionError(err);
  }
}

export async function setAdminActiveAction(_prev: unknown, formData: FormData) {
  try {
    const session = await requireSuperAdmin();
    const result = await setAdminActive(session.sub, {
      adminId: formData.get("adminId"),
      isActive: formData.get("isActive"),
    });
    revalidatePath("/admin/admins");
    return ok(result, result.isActive ? "Admin enabled" : "Admin disabled");
  } catch (err) {
    return actionError(err);
  }
}

export async function resetAdminPasswordAction(_prev: unknown, formData: FormData) {
  try {
    const session = await requireSuperAdmin();
    const result = await resetAdminPassword(session.sub, {
      adminId: formData.get("adminId"),
      password: formData.get("password"),
    });
    revalidatePath("/admin/admins");
    return ok(result, "Password reset. The admin must change it at next login.");
  } catch (err) {
    return actionError(err);
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireRole } from "@/lib/rbac";
import { settingsSchema } from "./schema";
import { updateSettings } from "./service";

export async function updateSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireRole(session, ["SUPER_ADMIN"]);
    const data = settingsSchema.parse({
      orgName: formData.get("orgName"),
      currency: formData.get("currency"),
      timezone: formData.get("timezone"),
      billingDay: formData.get("billingDay") || 1,
      dueDay: formData.get("dueDay") || 10,
      lateFeePercent: formData.get("lateFeePercent") || 0,
      graceDays: formData.get("graceDays") || 0,
      utilityCatalog: formData.get("utilityCatalog") || "",
      templateReminder: formData.get("templateReminder") || "",
      templateReceived: formData.get("templateReceived") || "",
      templateOverdue: formData.get("templateOverdue") || "",
    });
    await updateSettings(session.sub, data);
    revalidatePath("/admin/settings");
    return ok(undefined, "Settings saved");
  } catch (err) {
    return actionError(err);
  }
}

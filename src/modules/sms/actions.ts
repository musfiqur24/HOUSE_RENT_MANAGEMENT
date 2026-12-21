"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireRole } from "@/lib/rbac";
import { smsSettingsSchema, testSmsSchema } from "./schema";
import { cancelSms, registerSmsWebhooks, resendSms, sendTestSms, updateSmsSettings } from "./service";

export async function updateSmsSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireRole(session, ["SUPER_ADMIN"]);
    const data = smsSettingsSchema.parse({
      enabled: formData.get("enabled") === "on",
      template: formData.get("template"),
      offlineWarningHours: formData.get("offlineWarningHours") || 24,
    });
    await updateSmsSettings(session.sub, data);
    revalidatePath("/admin/settings");
    revalidatePath("/admin/sms");
    return ok(undefined, "SMS settings saved");
  } catch (error) {
    return actionError(error);
  }
}

export async function sendTestSmsAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireRole(session, ["SUPER_ADMIN"]);
    const data = testSmsSchema.parse({
      phone: formData.get("phone"),
      body: formData.get("body") || "",
    });
    const result = await sendTestSms(session.sub, data.phone, data.body || undefined);
    revalidatePath("/admin/sms");
    revalidatePath("/admin/settings");
    return ok(result, result.message);
  } catch (error) {
    return actionError(error);
  }
}

export async function registerSmsWebhooksAction(_prev: unknown) {
  void _prev;
  try {
    const session = await getCurrentUser();
    requireRole(session, ["SUPER_ADMIN"]);
    const result = await registerSmsWebhooks(session.sub);
    revalidatePath("/admin/settings");
    return ok(result, result.registered.length ? `Registered ${result.registered.length} webhook(s)` : "Mock provider: no webhooks needed");
  } catch (error) {
    return actionError(error);
  }
}

export async function resendSmsAction(formData: FormData) {
  const session = await getCurrentUser();
  requireRole(session, ["SUPER_ADMIN"]);
  try {
    await resendSms(session.sub, String(formData.get("smsId")));
  } catch (error) {
    console.error("[sms] resend action failed", error);
  }
  revalidatePath("/admin/sms");
}

export async function cancelSmsAction(formData: FormData) {
  const session = await getCurrentUser();
  requireRole(session, ["SUPER_ADMIN"]);
  try {
    await cancelSms(session.sub, String(formData.get("smsId")));
  } catch (error) {
    console.error("[sms] cancel action failed", error);
  }
  revalidatePath("/admin/sms");
}

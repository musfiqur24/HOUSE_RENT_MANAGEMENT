"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireRole } from "@/lib/rbac";
import { HOUSE_RENT_KEY } from "./model";
import { chargeTypeSchema, settingsSchema } from "./schema";
import { getSettings, updateChargeTypes, updateSettings } from "./service";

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

/** Adds a charge type or updates an existing one (by key). */
export async function saveChargeTypeAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireRole(session, ["SUPER_ADMIN"]);
    const data = chargeTypeSchema.parse({
      key: formData.get("key") || "",
      name: formData.get("name"),
      kind: formData.get("kind") || "FIXED",
      amount: formData.get("amount") ?? undefined,
    });
    const settings: any = await getSettings();
    const existing = (settings.chargeTypes || []).map((charge: any) => ({
      key: charge.key,
      name: charge.name,
      kind: charge.kind || "FIXED",
      enabled: charge.enabled !== false,
      defaultAmount: charge.defaultAmount || 0,
    }));
    const key = data.key || data.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").slice(0, 40);
    const existingEntry = existing.find((charge: any) => charge.key === key);
    const duplicate = existing.some(
      (charge: any) => charge.key !== key && String(charge.name).trim().toLowerCase() === data.name.trim().toLowerCase()
    );
    if (duplicate) return { ok: false as const, error: "A charge with this name already exists", code: "DUPLICATE" };
    // A new charge whose derived key is taken must not silently overwrite that entry.
    if (!data.key && existingEntry) return { ok: false as const, error: "A charge with this name already exists", code: "DUPLICATE" };
    // Hidden amount (Variable) keeps the stored default instead of wiping it.
    const defaultAmount = data.amount !== undefined ? Math.round(data.amount * 100) : existingEntry?.defaultAmount || 0;
    const entry = { key, name: data.name.trim(), kind: data.kind, enabled: true, defaultAmount };
    const index = existing.findIndex((charge: any) => charge.key === key);
    if (index >= 0) existing[index] = { ...existing[index], ...entry, enabled: existing[index].enabled };
    else existing.push(entry);
    await updateChargeTypes(session.sub, existing);
    revalidatePath("/admin/settings");
    return ok(undefined, "Charge type saved");
  } catch (err) {
    return actionError(err);
  }
}

/** Enables/disables a charge type. House Rent can never be disabled. */
export async function toggleChargeTypeAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireRole(session, ["SUPER_ADMIN"]);
    const key = String(formData.get("key") || "");
    const enabled = String(formData.get("enabled")) === "true";
    if (key === HOUSE_RENT_KEY && !enabled) return actionError(new Error("House Rent is required and cannot be disabled"));
    const settings: any = await getSettings();
    const chargeTypes = (settings.chargeTypes || []).map((charge: any) => ({
      key: charge.key,
      name: charge.name,
      kind: charge.kind || "FIXED",
      enabled: charge.key === key ? enabled : charge.enabled !== false,
      defaultAmount: charge.defaultAmount || 0,
    }));
    await updateChargeTypes(session.sub, chargeTypes);
    revalidatePath("/admin/settings");
    return ok(undefined, enabled ? "Charge type enabled" : "Charge type disabled");
  } catch (err) {
    return actionError(err);
  }
}

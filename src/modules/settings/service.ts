import { connectDB } from "@/lib/db";
import { DEFAULT_CHARGE_TYPES, HOUSE_RENT_KEY, SettingsModel } from "./model";

/** Returns the singleton settings document, creating defaults if needed. */
export async function getSettings() {
  await connectDB();
  let doc = await SettingsModel.findOne({ key: "singleton" }).lean();
  if (!doc) {
    await SettingsModel.create({ key: "singleton" });
    doc = await SettingsModel.findOne({ key: "singleton" }).lean();
  }
  // Safe migration: documents created before charge types existed get the defaults once.
  if (!doc?.chargeTypes?.length) {
    await SettingsModel.updateOne(
      { key: "singleton", $or: [{ chargeTypes: { $exists: false } }, { chargeTypes: { $size: 0 } }] },
      { $set: { chargeTypes: DEFAULT_CHARGE_TYPES.map((charge) => ({ ...charge })) } }
    );
    doc = await SettingsModel.findOne({ key: "singleton" }).lean();
  }
  return doc;
}

/** Enabled charge types used by the tenant assignment form. House Rent always comes first. */
export async function getChargeTypes() {
  const settings: any = await getSettings();
  return (settings.chargeTypes || [])
    .filter((charge: any) => charge.enabled !== false || charge.key === HOUSE_RENT_KEY)
    .map((charge: any) => ({
      key: charge.key,
      name: charge.name,
      kind: charge.kind || "FIXED",
      required: charge.required === true || charge.key === HOUSE_RENT_KEY,
      defaultAmount: charge.defaultAmount || 0,
    }));
}

/** Upserts the full charge-type list. House Rent always stays present, required and enabled. */
export async function updateChargeTypes(actorId: string, chargeTypes: Array<{ key: string; name: string; kind: "FIXED" | "VARIABLE"; enabled: boolean; defaultAmount: number }>) {
  await connectDB();
  const byKey = new Map(chargeTypes.map((charge) => [charge.key, charge]));
  const houseRent = byKey.get(HOUSE_RENT_KEY) || { ...DEFAULT_CHARGE_TYPES[0] };
  byKey.set(HOUSE_RENT_KEY, { ...houseRent, key: HOUSE_RENT_KEY, required: true, enabled: true } as any);
  const normalized = [...byKey.values()].map((charge) => ({
    key: charge.key,
    name: charge.name,
    kind: charge.kind,
    enabled: charge.enabled !== false,
    required: charge.key === HOUSE_RENT_KEY,
    defaultAmount: Math.max(0, Math.round(charge.defaultAmount || 0)),
  }));
  await SettingsModel.updateOne({ key: "singleton" }, { $set: { chargeTypes: normalized } }, { upsert: true });
  await (await import("@/modules/audit/service")).writeAudit({
    actorId,
    action: "settings.charge_types",
    entityType: "Settings",
    entityId: "singleton",
    after: { chargeTypes: normalized.map((charge) => ({ key: charge.key, enabled: charge.enabled })) },
  });
  return normalized;
}

export async function updateSettings(actorId: string, input: any) {
  await connectDB();
  const catalog = String(input.utilityCatalog || "")
    .split(",")
    .map((line: string) => line.trim())
    .filter(Boolean)
    .map((line: string) => {
      const [name, amount, type] = line.split(":").map((v) => v?.trim());
      return { name: name || "Fee", amount: Math.round(Number(amount || 0) * 100), type: type === "VARIABLE" ? "VARIABLE" : "FIXED" };
    });

  const doc = await SettingsModel.findOneAndUpdate(
    { key: "singleton" },
    {
      $set: {
        orgName: input.orgName,
        currency: input.currency.toUpperCase(),
        timezone: input.timezone,
        "defaults.billingDay": input.billingDay,
        "defaults.dueDay": input.dueDay,
        "defaults.lateFeePercent": input.lateFeePercent,
        "defaults.graceDays": input.graceDays,
        ...(catalog.length ? { utilityCatalog: catalog } : {}),
        templates: [
          { key: "RENT_REMINDER", body: input.templateReminder || "" },
          { key: "PAYMENT_RECEIVED", body: input.templateReceived || "" },
          { key: "OVERDUE", body: input.templateOverdue || "" },
        ],
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  await (await import("@/modules/audit/service")).writeAudit({
    actorId,
    action: "settings.update",
    entityType: "Settings",
    entityId: "singleton",
    after: { orgName: input.orgName, currency: input.currency },
  });
  return doc;
}

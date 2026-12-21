import { connectDB } from "@/lib/db";
import { SettingsModel } from "./model";

/** Returns the singleton settings document, creating defaults if needed. */
export async function getSettings() {
  await connectDB();
  let doc = await SettingsModel.findOne({ key: "singleton" }).lean();
  if (!doc) {
    await SettingsModel.create({ key: "singleton" });
    doc = await SettingsModel.findOne({ key: "singleton" }).lean();
  }
  return doc;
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

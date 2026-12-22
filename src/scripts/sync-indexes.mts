import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Mongo "migration" step for schema changes.
 *
 * MongoDB is schemaless, so new fields (e.g. ownerId) need no data migration,
 * but their indexes must be created in environments where autoIndex is off.
 * `syncIndexes()` creates missing indexes and drops ones no longer declared.
 *
 * Safe to re-run. Requires MONGODB_URI. If a new unique index conflicts with
 * existing duplicate data it will fail and report the offending collection.
 */

for (const file of [".env.local", ".env"]) {
  const full = path.resolve(process.cwd(), file);
  if (existsSync(full)) {
    const load = (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile;
    if (typeof load === "function") load(full);
    break;
  }
}

const { connectDB } = await import("../lib/db");
const { UserModel } = await import("../modules/auth/model");
const { BuildingModel, FloorModel, ApartmentModel } = await import("../modules/properties/model");
const { TenancyModel, TenantProfileModel } = await import("../modules/tenancies/model");
const { InvoiceModel, PaymentModel } = await import("../modules/billing/model");
const { AnnouncementModel, NotificationModel } = await import("../modules/notifications/model");
const { SmsLogModel } = await import("../modules/sms/model");
const { AuditLogModel } = await import("../modules/audit/model");
const { SettingsModel } = await import("../modules/settings/model");
const { LedgerEntryModel, LedgerSequenceModel } = await import("../modules/ledger/model");
const { PaymentAllocationModel, InvoiceAccessTokenModel } = await import("../modules/payments/model");

const models = [
  UserModel,
  BuildingModel,
  FloorModel,
  ApartmentModel,
  TenantProfileModel,
  TenancyModel,
  InvoiceModel,
  PaymentModel,
  AnnouncementModel,
  NotificationModel,
  SmsLogModel,
  AuditLogModel,
  SettingsModel,
  LedgerEntryModel,
  LedgerSequenceModel,
  PaymentAllocationModel,
  InvoiceAccessTokenModel,
];

async function main() {
  await connectDB();
  // Normalize the index-friendly reversal flag before syncing indexes.
  await PaymentAllocationModel.updateMany({ reversedAt: { $exists: true }, isReversed: { $exists: false } }, { $set: { isReversed: true } });
  await PaymentAllocationModel.updateMany({ reversedAt: { $exists: false }, isReversed: { $exists: false } }, { $set: { isReversed: false } });
  console.log("Syncing indexes...");
  for (const model of models) {
    try {
      const dropped = await model.syncIndexes();
      console.log(`  ${model.modelName}: ok${dropped.length ? ` (dropped ${dropped.join(", ")})` : ""}`);
    } catch (error) {
      console.error(`  ${model.modelName}: FAILED`, error instanceof Error ? error.message : error);
      process.exitCode = 1;
    }
  }
  console.log("Index sync complete.");
  process.exit(process.exitCode ?? 0);
}

main().catch((err) => {
  console.error("Index sync failed:", err?.message || err);
  process.exit(1);
});

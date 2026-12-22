import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Resets the local demo database: removes every application record (buildings,
 * tenants, tenancies, invoices, payments, allocations, ledger, links,
 * notifications, SMS logs, audit entries, counters and non-super-admin users)
 * while KEEPING the super admin account (email + password) and the settings
 * singleton.
 *
 * Dry-run by default; pass --yes to delete. Refuses to run without a super admin.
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
const { PaymentAllocationModel, InvoiceAccessTokenModel, CounterModel } = await import("../modules/payments/model");
const { LedgerEntryModel, LedgerSequenceModel } = await import("../modules/ledger/model");
const { NotificationModel, AnnouncementModel } = await import("../modules/notifications/model");
const { SmsLogModel } = await import("../modules/sms/model");
const { AuditLogModel } = await import("../modules/audit/model");

const CONFIRM = process.argv.includes("--yes");

async function main() {
  await connectDB();
  const superAdmin: any = await UserModel.findOne({ role: "SUPER_ADMIN" }).select("email").lean();
  if (!superAdmin) {
    console.error("No SUPER_ADMIN user found. Aborting so the platform owner is never lost.");
    process.exit(1);
  }

  const targets: Array<[string, any, Record<string, unknown>?]> = [
    ["payment allocations", PaymentAllocationModel],
    ["ledger entries", LedgerEntryModel],
    ["ledger sequences", LedgerSequenceModel],
    ["invoice access tokens", InvoiceAccessTokenModel],
    ["payments", PaymentModel],
    ["invoices", InvoiceModel],
    ["tenancies", TenancyModel],
    ["tenant profiles", TenantProfileModel],
    ["apartments", ApartmentModel],
    ["floors", FloorModel],
    ["buildings", BuildingModel],
    ["notifications", NotificationModel],
    ["announcements", AnnouncementModel],
    ["SMS logs", SmsLogModel],
    ["audit logs", AuditLogModel],
    ["receipt counters", CounterModel],
    ["other users", UserModel, { _id: { $ne: superAdmin._id } }],
  ];

  const counts: Array<[string, number]> = [];
  for (const [label, model, filter] of targets) counts.push([label, await model.countDocuments(filter ?? {})]);

  console.log(`Super admin kept: ${superAdmin.email}`);
  console.log(CONFIRM ? "Deleting demo data..." : "Demo data found (dry run):");
  for (const [label, count] of counts) console.log(`  ${label}: ${count}`);
  const total = counts.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) {
    console.log("Nothing to delete.");
    process.exit(0);
  }
  if (!CONFIRM) {
    console.log("Re-run with --yes to delete.");
    process.exit(0);
  }

  for (const [label, model, filter] of targets) {
    const result = await model.deleteMany(filter ?? {});
    console.log(`  deleted ${label}: ${result.deletedCount ?? 0}`);
  }
  console.log("Demo data removed. The super admin account and settings were kept.");
  process.exit(0);
}

main().catch((error) => {
  console.error("Demo reset failed:", error?.message || error);
  process.exit(1);
});

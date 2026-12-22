import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Demo dataset for reports/statement testing. Re-runnable: everything owned by
 * the demo admin (and the demo tenant accounts) is removed first.
 *
 * Creates: 1 admin, 2 buildings, 2 floors, 5 apartments, 4 tenants, monthly
 * invoices, a partial payment, a 2-month gap followed by a lump sum, an
 * overpayment that becomes credit, and one ended tenancy.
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
const { hashPassword } = await import("../lib/password");
const { monthKey } = await import("../lib/utils");
const { UserModel } = await import("../modules/auth/model");
const { BuildingModel, FloorModel, ApartmentModel } = await import("../modules/properties/model");
const { TenancyModel, TenantProfileModel } = await import("../modules/tenancies/model");
const { InvoiceModel, PaymentModel } = await import("../modules/billing/model");
const { NotificationModel, AnnouncementModel } = await import("../modules/notifications/model");
const { SmsLogModel } = await import("../modules/sms/model");
const { LedgerEntryModel, LedgerSequenceModel } = await import("../modules/ledger/model");
const { PaymentAllocationModel, InvoiceAccessTokenModel } = await import("../modules/payments/model");
const { assignTenancy, endTenancy } = await import("../modules/tenancies/service");
const { generateInvoice, issueInvoice } = await import("../modules/billing/service");
const { recordPayment } = await import("../modules/payments/service");
const { runBillingMaintenance } = await import("../modules/billing/cron");

const ADMIN_PHONE = "01700000001";
const TENANT_PHONES = ["01710000001", "01710000002", "01710000003", "01710000004"];
const ADMIN_PASSWORD = "Admin@12345";

async function cleanupDemo() {
  const admin: any = await UserModel.findOne({ phone: ADMIN_PHONE });
  if (!admin) return;
  const ownerId = admin._id;
  const tenancies: any[] = await TenancyModel.find({ ownerId }).select("_id userId").lean();
  const tenancyIds = tenancies.map((tenancy) => tenancy._id);
  const tenantUserIds = tenancies.map((tenancy) => tenancy.userId);
  await Promise.all([
    InvoiceModel.deleteMany({ ownerId }),
    PaymentModel.deleteMany({ ownerId }),
    PaymentAllocationModel.deleteMany({ ownerId }),
    LedgerEntryModel.deleteMany({ ownerId }),
    LedgerSequenceModel.deleteMany({ tenancyId: { $in: tenancyIds } }),
    InvoiceAccessTokenModel.deleteMany({ ownerId }),
    NotificationModel.deleteMany({ userId: { $in: [...tenantUserIds, admin._id] } }),
    SmsLogModel.deleteMany({ ownerId }),
    AnnouncementModel.deleteMany({ ownerId }),
    TenancyModel.deleteMany({ ownerId }),
    TenantProfileModel.deleteMany({ ownerId }),
  ]);
  await ApartmentModel.deleteMany({ ownerId });
  await FloorModel.deleteMany({ ownerId });
  await BuildingModel.deleteMany({ ownerId });
  await UserModel.deleteMany({ _id: { $in: [...tenantUserIds, admin._id] } });
  console.log("Removed the previous demo workspace.");
}

function periodOffset(monthsAgo: number) {
  const now = new Date();
  return monthKey(new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1));
}

async function main() {
  await connectDB();
  await cleanupDemo();

  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  const admin: any = await UserModel.create({
    role: "ADMIN",
    name: "Demo Admin",
    phone: ADMIN_PHONE,
    passwordHash,
    mustChangePassword: false,
    isActive: true,
  });
  const viewer = { sub: String(admin._id), role: "ADMIN" as const };

  const buildings: any[] = [];
  const apartments: any[] = [];
  for (const [index, name] of ["Demo Heights", "Demo Gardens"].entries()) {
    const building: any = await BuildingModel.create({ ownerId: admin._id, name, address: `Road ${index + 1}, Dhaka` });
    buildings.push(building);
    const floor: any = await FloorModel.create({ ownerId: admin._id, buildingId: building._id, label: `Floor ${index + 1}`, order: 1 });
    const count = index === 0 ? 3 : 2;
    for (let unit = 1; unit <= count; unit += 1) {
      const apartment: any = await ApartmentModel.create({
        ownerId: admin._id,
        buildingId: building._id,
        floorId: floor._id,
        unitCode: `${name.split(" ")[1].slice(0, 1)}-${index + 1}0${unit}`,
        bedrooms: 2,
        bathrooms: 1,
        defaultRent: 1_200_000,
        status: "VACANT",
      });
      apartments.push(apartment);
    }
  }

  const people = [
    { name: "Rahim Uddin", apartment: apartments[0], rent: 1_200_000 },
    { name: "Fatima Akter", apartment: apartments[1], rent: 1_200_000 },
    { name: "Karim Mia", apartment: apartments[2], rent: 1_000_000 },
    { name: "Nasrin Sultana", apartment: apartments[3], rent: 1_100_000 },
  ];
  const tenancies: any[] = [];
  for (const [index, person] of people.entries()) {
    const result = await assignTenancy(
      String(admin._id),
      {
        apartmentId: String(person.apartment._id),
        fullName: person.name,
        phone: TENANT_PHONES[index],
        startDate: new Date(new Date().getFullYear(), new Date().getMonth() - 4, 1).toISOString().slice(0, 10),
        leaseEndDate: new Date(new Date().getFullYear(), new Date().getMonth() + 8, 1).toISOString().slice(0, 10),
        monthlyRent: person.rent / 100,
        deposit: 2_400_000 / 100,
        billingDay: 1,
        dueDay: 10,
        familyMembers: 2,
      },
      viewer
    );
    tenancies.push(result);
    console.log(`${person.name}: tenant login ${result.userPhone} / ${result.generatedPassword}`);
  }

  const periods = [periodOffset(3), periodOffset(2), periodOffset(1), periodOffset(0)];
  const invoicesByTenancy: Record<string, any[]> = {};
  for (const tenancy of tenancies) {
    invoicesByTenancy[tenancy.tenancyId] = [];
    for (const period of periods) {
      const generated = await generateInvoice({ tenancyId: tenancy.tenancyId, period, actorId: String(admin._id), viewer });
      await issueInvoice(String(admin._id), String((generated.invoice as any)._id), viewer);
      invoicesByTenancy[tenancy.tenancyId].push(generated.invoice);
    }
  }

  const pay = (tenancyId: string, amountMinor: number, reference: string) =>
    recordPayment({
      tenancyId,
      amountMinor,
      method: reference.startsWith("BANK") ? "BANK" : reference.startsWith("BKASH") ? "MOBILE_WALLET" : "CASH",
      reference,
      recordedBy: String(admin._id),
      source: "ADMIN",
      viewer,
    });

  // 1) Partial payment on the oldest month.
  await pay(tenancies[0].tenancyId, 600_000, "CASH-PARTIAL-1");
  // 2) Two skipped months, then a lump sum covering both + half of month 3.
  await pay(tenancies[1].tenancyId, 2_800_000, "BKASH-LUMP-1");
  // 3) Overpayment: 4 months + 5,000 extra becomes credit.
  await pay(tenancies[2].tenancyId, 4_500_000, "BANK-OVER-1");
  // 4) One month paid, then move out.
  await pay(tenancies[3].tenancyId, 1_100_000, "CASH-END-1");
  await endTenancy(String(admin._id), {
    tenancyId: tenancies[3].tenancyId,
    endDate: new Date().toISOString().slice(0, 10),
    endReason: "Demo move-out",
    depositRefund: 0,
    deductions: 0,
  }, viewer);

  await runBillingMaintenance();
  console.log("\nDemo data ready.");
  console.log(`Admin login: ${ADMIN_PHONE} / ${ADMIN_PASSWORD}`);
  console.log(`Tenant logins: ${TENANT_PHONES.join(", ")} (passwords printed above)`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Demo seed failed:", error?.message || error);
  process.exit(1);
});

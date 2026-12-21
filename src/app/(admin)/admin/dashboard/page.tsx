export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { connectDB } from "@/lib/db";
import { ApartmentModel, BuildingModel } from "@/modules/properties/model";
import { TenancyModel } from "@/modules/tenancies/model";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { monthKey } from "@/lib/utils";
import { formatMoney } from "@/lib/money";


export default async function AdminDashboard() {
  await connectDB();
  const period = monthKey(new Date());
  const [totalUnits, occupied, activeTenancies, invoices, payments] = await Promise.all([
    ApartmentModel.countDocuments({ isArchived: { $ne: true } }),
    ApartmentModel.countDocuments({ status: "OCCUPIED", isArchived: { $ne: true } }),
    TenancyModel.countDocuments({ status: "ACTIVE" }),
    InvoiceModel.find({ period }).lean(),
    PaymentModel.find({ status: "CONFIRMED", paidAt: { $gte: new Date(new Date().setDate(1)) } }).lean(),
  ]);
  const expected = invoices.reduce((s: number, i: any) => s + i.total, 0);
  const collected = payments.reduce((s: number, p: any) => s + p.amount, 0);
  const overdue = invoices.filter((i: any) => i.status === "OVERDUE").reduce((s: number, i: any) => s + i.balance, 0);
  const occupancy = totalUnits ? Math.round((occupied / totalUnits) * 100) : 0;

  return (
    <>
      <PageTitle title="Dashboard" subtitle={`${period} overview`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Occupancy" value={`${occupancy}%`} sub={`${occupied} of ${totalUnits} units`} />
        <Stat label="Active tenancies" value={String(activeTenancies)} />
        <Stat label="Expected this month" value={formatMoney(expected)} />
        <Stat label="Collected this month" value={formatMoney(collected)} />
        <Stat label="Overdue" value={formatMoney(overdue)} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card><CardContent className="p-5"><h2 className="font-semibold">Quick actions</h2><p className="mt-2 text-sm text-slate-600">Add properties, assign tenants, generate invoices and record payments from the sidebar.</p></CardContent></Card>
        <Card><CardContent className="p-5"><h2 className="font-semibold">Recent payments</h2><p className="mt-2 text-sm text-slate-600">{payments.length} confirmed payment(s) this month.</p></CardContent></Card>
      </div>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <Card><CardContent className="p-5"><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>{sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}</CardContent></Card>;
}

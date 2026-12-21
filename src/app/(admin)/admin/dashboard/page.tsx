export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { connectDB } from "@/lib/db";
import { ApartmentModel, BuildingModel } from "@/modules/properties/model";
import { TenancyModel } from "@/modules/tenancies/model";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { UserModel } from "@/modules/auth/model";
import { monthKey } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { redirect } from "next/navigation";


export default async function AdminDashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const scope = ownerFilter(user);
  const period = monthKey(new Date());
  const [totalUnits, occupied, activeTenancies, invoices, payments, buildings, adminCount] = await Promise.all([
    ApartmentModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    ApartmentModel.countDocuments({ status: "OCCUPIED", isArchived: { $ne: true }, ...scope }),
    TenancyModel.countDocuments({ status: "ACTIVE", ...scope }),
    InvoiceModel.find({ period, ...scope }).lean(),
    PaymentModel.find({ status: "CONFIRMED", paidAt: { $gte: new Date(new Date().setDate(1)) }, ...scope }).lean(),
    BuildingModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    user.role === "SUPER_ADMIN" ? UserModel.countDocuments({ role: "ADMIN", isActive: true }) : Promise.resolve(0),
  ]);
  const expected = invoices.reduce((s, i) => s + i.total, 0);
  const collected = payments.reduce((s, p) => s + p.amount, 0);
  const overdue = invoices.filter((i) => i.status === "OVERDUE").reduce((s, i) => s + i.balance, 0);
  const occupancy = totalUnits ? Math.round((occupied / totalUnits) * 100) : 0;

  return (
    <>
      <PageTitle
        title={user.role === "SUPER_ADMIN" ? "Platform dashboard" : "Dashboard"}
        subtitle={`${period} overview${user.role === "SUPER_ADMIN" ? " · all admin workspaces" : ""}`}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {user.role === "SUPER_ADMIN" && <Stat label="Admin workspaces" value={String(adminCount)} sub="active admins" />}
        <Stat label="Buildings" value={String(buildings)} />
        <Stat label="Occupancy" value={`${occupancy}%`} sub={`${occupied} of ${totalUnits} units`} />
        <Stat label="Active tenancies" value={String(activeTenancies)} />
        <Stat label="Expected this month" value={formatMoney(expected)} />
        <Stat label="Collected this month" value={formatMoney(collected)} />
        <Stat label="Overdue" value={formatMoney(overdue)} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <h2 className="font-semibold">Quick actions</h2>
            <p className="mt-2 text-sm text-slate-600">
              {user.role === "SUPER_ADMIN"
                ? "Create admins, review every workspace, and track platform metrics from the sidebar."
                : "Add properties, assign tenants, generate invoices and record payments from the sidebar."}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <h2 className="font-semibold">Recent payments</h2>
            <p className="mt-2 text-sm text-slate-600">{payments.length} confirmed payment(s) this month.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <Card><CardContent className="p-5"><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>{sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}</CardContent></Card>;
}

export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { connectDB } from "@/lib/db";
import { ApartmentModel, BuildingModel } from "@/modules/properties/model";
import { TenancyModel } from "@/modules/tenancies/model";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { UserModel } from "@/modules/auth/model";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { monthKey } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { redirect } from "next/navigation";

const PERIOD = monthKey(new Date());

export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const scope = ownerFilter(user);

  const [buildings, units, occupied, activeTenancies, invoices, payments] = await Promise.all([
    BuildingModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    ApartmentModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    ApartmentModel.countDocuments({ status: "OCCUPIED", isArchived: { $ne: true }, ...scope }),
    TenancyModel.countDocuments({ status: "ACTIVE", ...scope }),
    InvoiceModel.find({ period: PERIOD, ...scope }).lean(),
    PaymentModel.find({ status: "CONFIRMED", paidAt: { $gte: new Date(new Date().setDate(1)) }, ...scope }).lean(),
  ]);

  const expected = invoices.reduce((s, i) => s + i.total, 0);
  const collected = payments.reduce((s, p) => s + p.amount, 0);
  const overdue = invoices.filter((i) => i.status === "OVERDUE").reduce((s, i) => s + i.balance, 0);
  const occupancy = units ? Math.round((occupied / units) * 100) : 0;
  const collectionRate = expected ? Math.min(100, Math.round((collected / expected) * 100)) : 0;

  const adminRows = user.role === "SUPER_ADMIN" ? await buildAdminRows() : [];

  return (
    <>
      <PageTitle
        title="Reports"
        subtitle={user.role === "SUPER_ADMIN" ? "Platform-wide metrics for every admin workspace" : `Metrics for your workspace · ${PERIOD}`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Buildings" value={String(buildings)} />
        <Metric label="Units" value={String(units)} sub={`${occupancy}% occupied`} />
        <Metric label="Active tenancies" value={String(activeTenancies)} />
        <Metric label="Expected this month" value={formatMoney(expected)} />
        <Metric label="Collected this month" value={formatMoney(collected)} />
        <Metric label="Overdue" value={formatMoney(overdue)} />
        <Metric label="Collection rate" value={`${collectionRate}%`} />
      </div>

      <Card className="mt-6">
        <CardHeader><h2 className="font-semibold">Collection this month</h2></CardHeader>
        <CardContent>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${collectionRate}%` }} />
          </div>
          <p className="mt-2 text-sm text-slate-600">{formatMoney(collected)} collected of {formatMoney(expected)} expected · {collectionRate}%</p>
        </CardContent>
      </Card>

      {user.role === "SUPER_ADMIN" && (
        <Card className="mt-6">
          <CardHeader><h2 className="font-semibold">Per-admin breakdown</h2></CardHeader>
          <CardContent className="p-0">
            {adminRows.length === 0 ? (
              <div className="p-4"><EmptyState title="No admins yet" description="Create an admin from the Admins page." /></div>
            ) : (
              <div className="divide-y divide-slate-100">
                {adminRows.map((row) => (
                  <div key={row.id} className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900">{row.name}</span>
                        <Badge tone={row.isActive ? "green" : "slate"}>{row.isActive ? "active" : "disabled"}</Badge>
                      </div>
                      <p className="text-xs text-slate-500">{row.phone} · {row.buildings} buildings · {row.units} units · {row.tenants} tenants</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">{formatMoney(row.collected)} collected</p>
                      <p className="text-xs text-slate-500">{formatMoney(row.overdue)} overdue</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}

async function buildAdminRows() {
  const admins = await UserModel.find({ role: "ADMIN" }).select("name phone isActive").sort({ createdAt: -1 }).lean();
  return Promise.all(
    admins.map(async (admin) => {
      const scope = { ownerId: admin._id };
      const [buildings, units, tenants, invoices, payments] = await Promise.all([
        BuildingModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
        ApartmentModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
        TenancyModel.countDocuments({ status: "ACTIVE", ...scope }),
        InvoiceModel.find({ period: PERIOD, ...scope }).lean(),
        PaymentModel.find({ status: "CONFIRMED", paidAt: { $gte: new Date(new Date().setDate(1)) }, ...scope }).lean(),
      ]);
      return {
        id: String(admin._id),
        name: admin.name,
        phone: admin.phone,
        isActive: !!admin.isActive,
        buildings,
        units,
        tenants,
        collected: payments.reduce((s, p) => s + p.amount, 0),
        overdue: invoices.filter((i) => i.status === "OVERDUE").reduce((s, i) => s + i.balance, 0),
      };
    })
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-sm text-slate-600">{label}</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
        {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
      </CardContent>
    </Card>
  );
}

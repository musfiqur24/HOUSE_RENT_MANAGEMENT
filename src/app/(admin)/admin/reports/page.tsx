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
import { CollectionChart, CollectionDonut, type MonthlyPoint } from "@/modules/reports/charts";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Minus, Percent, Receipt, Users, Wallet, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const scope = ownerFilter(user);

  const now = new Date();
  const monthStart = (offset: number) => new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = monthStart(index - 5);
    return { key: monthKey(date), label: date.toLocaleString("en-US", { month: "short" }), date };
  });
  const historyStart = monthStart(-17);
  const historyKeys = Array.from({ length: 18 }, (_, index) => monthKey(monthStart(index - 17)));

  const [invoices, payments, buildings, units, occupied, activeTenancies] = await Promise.all([
    InvoiceModel.find({ period: { $in: historyKeys }, ...scope }).lean(),
    PaymentModel.find({ status: "CONFIRMED", paidAt: { $gte: historyStart }, ...scope }).lean(),
    BuildingModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    ApartmentModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    ApartmentModel.countDocuments({ status: "OCCUPIED", isArchived: { $ne: true }, ...scope }),
    TenancyModel.countDocuments({ status: "ACTIVE", ...scope }),
  ]);

  const expectedBy = new Map<string, number>();
  const overdueBy = new Map<string, number>();
  for (const invoice of invoices) {
    expectedBy.set(invoice.period, (expectedBy.get(invoice.period) ?? 0) + invoice.total);
    if (invoice.status === "OVERDUE") {
      overdueBy.set(invoice.period, (overdueBy.get(invoice.period) ?? 0) + invoice.balance);
    }
  }
  const collectedBy = new Map<string, number>();
  for (const payment of payments) {
    const key = monthKey(payment.paidAt ? new Date(payment.paidAt) : now);
    collectedBy.set(key, (collectedBy.get(key) ?? 0) + payment.amount);
  }

  const points: MonthlyPoint[] = months.map((month) => {
    const lastYearDate = new Date(month.date);
    lastYearDate.setFullYear(month.date.getFullYear() - 1);
    return {
      key: month.key,
      label: month.label,
      expected: expectedBy.get(month.key) ?? 0,
      collected: collectedBy.get(month.key) ?? 0,
      lastYear: collectedBy.get(monthKey(lastYearDate)) ?? 0,
    };
  });

  const currentKey = monthKey(now);
  const previousKey = monthKey(monthStart(-1));
  const lastYearKey = monthKey(new Date(now.getFullYear() - 1, now.getMonth(), 1));
  const at = (map: Map<string, number>, key: string) => map.get(key) ?? 0;

  const expected = at(expectedBy, currentKey);
  const collected = at(collectedBy, currentKey);
  const overdue = at(overdueBy, currentKey);
  const rate = expected ? Math.min(100, Math.round((collected / expected) * 100)) : 0;

  const previousExpected = at(expectedBy, previousKey);
  const previousCollected = at(collectedBy, previousKey);
  const previousOverdue = at(overdueBy, previousKey);
  const previousRate = previousExpected ? Math.min(100, Math.round((previousCollected / previousExpected) * 100)) : 0;
  const lastYearExpected = at(expectedBy, lastYearKey);
  const lastYearCollected = at(collectedBy, lastYearKey);
  const lastYearRate = lastYearExpected ? Math.min(100, Math.round((lastYearCollected / lastYearExpected) * 100)) : 0;

  const percentChange = (current: number, previous: number) =>
    previous === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - previous) / previous) * 100);

  const occupancy = units ? Math.round((occupied / units) * 100) : 0;
  const adminRows = user.role === "SUPER_ADMIN" ? await buildAdminRows() : [];

  return (
    <>
      <PageTitle
        title="Reports"
        subtitle={user.role === "SUPER_ADMIN" ? "Platform-wide metrics for every admin workspace" : `Metrics for your workspace · ${currentKey}`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TrendCard label="Expected this month" value={formatMoney(expected)} delta={percentChange(expected, previousExpected)} lastYear={formatMoney(lastYearExpected)} icon={Receipt} tone="amber" />
        <TrendCard label="Collected this month" value={formatMoney(collected)} delta={percentChange(collected, previousCollected)} lastYear={formatMoney(lastYearCollected)} icon={Wallet} tone="emerald" />
        <TrendCard label="Overdue" value={formatMoney(overdue)} delta={percentChange(overdue, previousOverdue)} goodWhenUp={false} lastYear={formatMoney(at(overdueBy, lastYearKey))} icon={AlertTriangle} tone="rose" />
        <TrendCard label="Collection rate" value={`${rate}%`} delta={rate - previousRate} deltaSuffix=" pts" lastYear={`${lastYearRate}%`} icon={Percent} tone="sky" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Collection overview</h2>
              <p className="mt-1 text-sm text-slate-500">Last 6 months · collected vs expected, with last year&apos;s collection</p>
            </div>
            <Badge tone="green">Monthly</Badge>
          </CardHeader>
          <CardContent>
            <CollectionChart data={points} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="font-semibold">This month</h2>
            <p className="mt-1 text-sm text-slate-500">{currentKey} collection health</p>
          </CardHeader>
          <CardContent>
            <CollectionDonut rate={rate} collected={collected} expected={expected} />
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
              <Mini label="Expected" value={formatMoney(expected)} />
              <Mini label="Collected" value={formatMoney(collected)} />
              <Mini label="Overdue" value={formatMoney(overdue)} tone="text-rose-600" />
              <Mini label="Last year" value={formatMoney(lastYearCollected)} />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Snapshot label="Buildings" value={String(buildings)} icon={Building2} />
        <Snapshot label="Units" value={String(units)} icon={Building2} />
        <Snapshot label="Occupancy" value={`${occupancy}%`} sub={`${occupied} of ${units} units`} icon={Percent} />
        <Snapshot label="Active tenancies" value={String(activeTenancies)} icon={Users} />
      </div>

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
  const now = new Date();
  const period = monthKey(now);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const admins = await UserModel.find({ role: "ADMIN" }).select("name phone isActive").sort({ createdAt: -1 }).lean();
  return Promise.all(
    admins.map(async (admin) => {
      const scope = { ownerId: admin._id };
      const [buildings, units, tenants, invoices, payments] = await Promise.all([
        BuildingModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
        ApartmentModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
        TenancyModel.countDocuments({ status: "ACTIVE", ...scope }),
        InvoiceModel.find({ period, ...scope }).lean(),
        PaymentModel.find({ status: "CONFIRMED", paidAt: { $gte: monthStart }, ...scope }).lean(),
      ]);
      return {
        id: String(admin._id),
        name: admin.name,
        phone: admin.phone,
        isActive: !!admin.isActive,
        buildings,
        units,
        tenants,
        collected: payments.reduce((sum, payment) => sum + payment.amount, 0),
        overdue: invoices.filter((invoice) => invoice.status === "OVERDUE").reduce((sum, invoice) => sum + invoice.balance, 0),
      };
    })
  );
}

function TrendCard({
  label,
  value,
  delta,
  deltaSuffix = "%",
  lastYear,
  goodWhenUp = true,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  delta: number;
  deltaSuffix?: string;
  lastYear: string;
  goodWhenUp?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  tone: "amber" | "emerald" | "rose" | "sky";
}) {
  const up = delta > 0;
  const flat = delta === 0;
  const good = flat ? true : goodWhenUp ? up : !up;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  const tones = {
    amber: { card: "border-amber-100 bg-gradient-to-br from-amber-50 to-white ring-1 ring-inset ring-amber-100", tile: "bg-amber-100 text-amber-700" },
    emerald: { card: "border-emerald-100 bg-gradient-to-br from-emerald-50 to-white ring-1 ring-inset ring-emerald-100", tile: "bg-emerald-100 text-emerald-700" },
    rose: { card: "border-rose-100 bg-gradient-to-br from-rose-50 to-white ring-1 ring-inset ring-rose-100", tile: "bg-rose-100 text-rose-600" },
    sky: { card: "border-sky-100 bg-gradient-to-br from-sky-50 to-white ring-1 ring-inset ring-sky-100", tile: "bg-sky-100 text-sky-700" },
  };
  const t = tones[tone];
  return (
    <Card className={t.card}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-slate-600">{label}</p>
          <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", t.tile)}>
            <Icon className="h-4 w-4" />
          </span>
        </div>
        <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
              good ? "bg-emerald-100/70 text-emerald-700" : "bg-rose-100/70 text-rose-600"
            )}
          >
            {flat ? <Minus className="h-3 w-3" /> : <Arrow className="h-3 w-3" />}
            {Math.abs(delta)}{deltaSuffix}
          </span>
          <span className="text-slate-400">vs previous month</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">Last year: {lastYear}</p>
      </CardContent>
    </Card>
  );
}

function Mini({ label, value, tone = "text-slate-900" }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className={cn("mt-0.5 truncate font-semibold", tone)}>{value}</p>
    </div>
  );
}

function Snapshot({ label, value, sub, icon: Icon }: { label: string; value: string; sub?: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{label}</p>
          <p className="truncate text-xl font-semibold text-slate-900">{value}</p>
          {sub && <p className="text-xs text-slate-400">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

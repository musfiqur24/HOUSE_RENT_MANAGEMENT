export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { getCurrentUser } from "@/lib/current-user";
import { listBuildings } from "@/modules/properties/repository";
import { CreateAdminForm } from "@/modules/admins/components/create-admin-form";
import { CreateBuildingForm } from "@/modules/properties/components/create-building-form";
import { getDashboardData, type DashboardQuery } from "@/modules/dashboard/service";
import { AgingChart, BuildingCollectionChart, MethodSplitChart } from "@/modules/dashboard/charts";
import { CollectionChart } from "@/modules/reports/charts";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDateLocalized, formatMoneyLocalized } from "@/lib/format";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CreditCard,
  FilePlus2,
  Megaphone,
  MessageSquare,
  Percent,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<DashboardQuery> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const [data, buildings, t, locale] = await Promise.all([
    getDashboardData({ buildingId: query.buildingId, from: query.from, to: query.to }, user, await getLocale()),
    listBuildings(user),
    getTranslations(),
    getLocale(),
  ]);
  const isSuper = user.role === "SUPER_ADMIN";
  const money = (value: number) => formatMoneyLocalized(value, locale, "BDT");
  const filterQuery = new URLSearchParams({
    ...(query.buildingId ? { buildingId: query.buildingId } : {}),
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
  }).toString();

  return (
    <>
      <PageTitle
        title={isSuper ? t("dashboard.platformTitle") : t("dashboard.title")}
        subtitle={t("dashboard.subtitle", { period: data.monthly[data.monthly.length - 1]?.key || "" })}
        action={
          isSuper ? (
            <Modal title="Create admin" description="Spin up a new admin workspace." trigger={<><Plus className="mr-2 h-4 w-4" /> {t("nav.admins")}</>}>
              <CreateAdminForm />
            </Modal>
          ) : (
            <Modal title="Add building" description="Create a new property in your workspace." trigger={<><Plus className="mr-2 h-4 w-4" /> {t("properties.buildings")}</>}>
              <CreateBuildingForm />
            </Modal>
          )
        }
      />

      <form method="get" className="mb-5 flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-sm">
        <label className="flex min-w-40 flex-col gap-1">
          <span className="text-[11px] text-slate-500">{t("dashboard.filters.building")}</span>
          <select name="buildingId" defaultValue={query.buildingId || ""} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2">
            <option value="">{t("common.all")}</option>
            {buildings.map((building: { _id: unknown; name: string }) => <option key={String(building._id)} value={String(building._id)}>{building.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-500">{t("dashboard.filters.from")}</span>
          <input type="month" name="from" defaultValue={query.from || ""} className="min-h-10 rounded-lg border border-slate-300 px-2" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-500">{t("dashboard.filters.to")}</span>
          <input type="month" name="to" defaultValue={query.to || ""} className="min-h-10 rounded-lg border border-slate-300 px-2" />
        </label>
        <button type="submit" className="min-h-10 rounded-xl bg-brand-600 px-4 font-medium text-white hover:bg-brand-700">{t("dashboard.filters.apply")}</button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi href={`/admin/reports/building-rent?${filterQuery}`} label={t("dashboard.kpi.expected")} value={money(data.kpis.expected)} icon={FilePlus2} tone="amber" />
        <Kpi href={`/admin/reports/building-rent?${filterQuery}`} label={t("dashboard.kpi.collected")} value={money(data.kpis.collected)} icon={Wallet} tone="emerald" />
        <Kpi href={`/admin/reports/arrears-aging?${filterQuery}`} label={t("dashboard.kpi.outstanding")} value={money(data.kpis.outstanding)} icon={AlertTriangle} tone="rose" />
        <Kpi href={`/admin/reports/building-rent?${filterQuery}`} label={t("dashboard.kpi.collectionRate")} value={`${data.kpis.collectionRate}%`} icon={Percent} tone="sky" />
        <Kpi href="/admin/properties" label={t("dashboard.kpi.occupancy")} value={`${data.kpis.occupancy}%`} sub={`${data.kpis.occupied} / ${data.kpis.units}`} icon={Building2} tone="emerald" />
        <Kpi href="/admin/properties" label={t("dashboard.kpi.vacant")} value={String(data.kpis.vacant)} icon={Building2} tone="slate" />
        <Kpi href={`/admin/reports/arrears-aging?${filterQuery}`} label={t("dashboard.kpi.tenantsWithArrears")} value={String(data.kpis.tenantsWithArrears)} icon={Users} tone="rose" />
        <Kpi href={`/admin/reports/tenant-rent?${filterQuery}`} label={t("dashboard.kpi.creditHeld")} value={money(data.kpis.creditHeld)} icon={CreditCard} tone="blue" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader><h2 className="font-semibold">{t("dashboard.charts.monthly")}</h2></CardHeader>
          <CardContent><CollectionChart data={data.monthly} /></CardContent>
        </Card>
        <Card>
          <CardHeader><h2 className="font-semibold">{t("dashboard.charts.byBuilding")}</h2></CardHeader>
          <CardContent><BuildingCollectionChart data={data.byBuilding} /></CardContent>
        </Card>
        <Card>
          <CardHeader><h2 className="font-semibold">{t("dashboard.charts.methods")}</h2></CardHeader>
          <CardContent><MethodSplitChart data={data.methods} /></CardContent>
        </Card>
        <Card>
          <CardHeader><h2 className="font-semibold">{t("dashboard.charts.aging")}</h2></CardHeader>
          <CardContent><AgingChart data={data.aging} /></CardContent>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between"><h2 className="font-semibold">{t("dashboard.lists.recentPayments")}</h2><Link href="/admin/payments" className="text-xs text-brand-700">{t("dashboard.lists.viewAll")}</Link></CardHeader>
          <CardContent>
            {data.recentPayments.length === 0 ? <Empty label={t("dashboard.lists.empty")} /> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {data.recentPayments.map((payment) => (
                  <li key={payment.id}>
                    <Link href={`/admin/payments/${payment.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-700">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{payment.tenant} · {payment.unit}</span>
                        <span className="text-xs text-slate-500">{payment.receiptNo || ""} · {formatDateLocalized(payment.paidAt, locale)}</span>
                      </span>
                      <span className="shrink-0 font-semibold">{money(payment.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between"><h2 className="font-semibold">{t("dashboard.lists.pendingClaims")}</h2><Link href="/admin/payments" className="text-xs text-brand-700">{t("dashboard.lists.viewAll")}</Link></CardHeader>
          <CardContent>
            {data.pendingClaims.length === 0 ? <Empty label={t("dashboard.lists.empty")} /> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {data.pendingClaims.map((payment) => (
                  <li key={payment.id}>
                    <Link href={`/admin/payments/${payment.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-700">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{payment.tenant} · {payment.unit}</span>
                        <span className="text-xs text-slate-500">{formatDateLocalized(payment.paidAt, locale)}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <Badge tone="amber">{t("status.PENDING_CONFIRMATION")}</Badge>
                        <span className="font-semibold">{money(payment.amount)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between"><h2 className="font-semibold">{t("dashboard.lists.topOverdue")}</h2><Link href={`/admin/reports/arrears-aging?${filterQuery}`} className="text-xs text-brand-700">{t("dashboard.lists.viewAll")}</Link></CardHeader>
          <CardContent>
            {data.topOverdue.length === 0 ? <Empty label={t("dashboard.lists.empty")} /> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {data.topOverdue.map((row) => (
                  <li key={row.tenancyId}>
                    <Link href={`/admin/tenants/${row.tenancyId}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-700">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{row.tenant}</span>
                        <span className="text-xs text-slate-500">{row.building} · {row.unit}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-rose-600">{money(row.outstanding)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold">{t("dashboard.lists.leasesEnding")}</h2></CardHeader>
          <CardContent>
            {data.leasesEnding.length === 0 ? <Empty label={t("dashboard.lists.empty")} /> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {data.leasesEnding.map((row) => (
                  <li key={row.tenancyId}>
                    <Link href={`/admin/tenants/${row.tenancyId}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-700">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{row.tenant}</span>
                        <span className="text-xs text-slate-500">{row.unit}</span>
                      </span>
                      <span className="shrink-0 text-xs font-medium text-amber-700">{formatDateLocalized(row.leaseEndDate, locale)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader><h2 className="font-semibold">{t("common.actions")}</h2></CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {isSuper ? (
              <>
                <ActionLink href="/admin/admins" icon={ShieldCheck} title={t("nav.admins")} hint="Access & passwords" />
                <ActionLink href="/admin/reports" icon={Percent} title={t("nav.reports")} hint={t("reports.subtitle")} />
              </>
            ) : (
              <>
                <ActionLink href="/admin/tenants" icon={UserPlus} title={t("nav.tenants")} hint={t("tenants.title")} />
                <ActionLink href="/admin/billing" icon={FilePlus2} title={t("billing.generate")} hint={t("billing.title")} />
              </>
            )}
            <ActionLink href="/admin/payments" icon={CreditCard} title={t("nav.payments")} hint={t("payments.subtitle")} />
            <ActionLink href="/admin/announcements" icon={Megaphone} title={t("nav.announcements")} hint={t("announcements.subtitle")} />
            <ActionLink href={isSuper ? "/admin/sms" : "/admin/reports"} icon={isSuper ? MessageSquare : Percent} title={isSuper ? t("nav.sms") : t("nav.reports")} hint="" />
          </div>
        </CardContent>
      </Card>
    </>
  );
}

const TONES = {
  amber: "border-amber-100 bg-gradient-to-br from-amber-50 to-white",
  emerald: "border-emerald-100 bg-gradient-to-br from-emerald-50 to-white",
  rose: "border-rose-100 bg-gradient-to-br from-rose-50 to-white",
  sky: "border-sky-100 bg-gradient-to-br from-sky-50 to-white",
  blue: "border-blue-100 bg-gradient-to-br from-blue-50 to-white",
  slate: "border-slate-200 bg-white",
} as const;

function Kpi({
  href,
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  href: string;
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof TONES;
}) {
  return (
    <Link href={href} className={cn("rounded-2xl border p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md", TONES[tone])}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-600">{label}</p>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <p className="mt-2 truncate text-xl font-semibold tracking-tight text-slate-900">{value}</p>
      {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
    </Link>
  );
}

function Empty({ label }: { label: string }) {
  return <p className="py-6 text-center text-sm text-slate-400">{label}</p>;
}

function ActionLink({ href, icon: Icon, title, hint }: { href: string; icon: React.ComponentType<{ className?: string }>; title: string; hint: string }) {
  return (
    <Link href={href} className="group flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/80 bg-white/70 p-3 transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/60 hover:shadow-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 transition group-hover:bg-brand-100">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-slate-800">{title}</span>
        {hint && <span className="block truncate text-xs text-slate-500">{hint}</span>}
      </span>
    </Link>
  );
}

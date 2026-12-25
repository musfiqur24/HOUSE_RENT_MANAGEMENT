export const dynamic = "force-dynamic";
import { Badge, PageTitle, Select } from "@/components/ui/primitives";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { AppCard } from "@/components/ui/app-card";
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
  BarChart3,
  Building2,
  ChevronRight,
  CreditCard,
  DoorOpen,
  FilePlus2,
  Filter,
  LayoutGrid,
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

      <AppCard
        title="Filters"
        icon={Filter}
        className="mb-4"
      >
        <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
          <label className="flex min-w-40 flex-col gap-1">
            <span className="text-[11px] text-ink-muted">{t("dashboard.filters.building")}</span>
            <AutoSubmitSelect name="buildingId" defaultValue={query.buildingId || ""}>
              <option value="">{t("common.all")}</option>
              {buildings.map((building: { _id: unknown; name: string }) => <option key={String(building._id)} value={String(building._id)}>{building.name}</option>)}
            </AutoSubmitSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-ink-muted">{t("dashboard.filters.from")}</span>
            <input type="month" name="from" defaultValue={query.from || ""} className="min-h-10 rounded-lg border border-card-border px-2" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-ink-muted">{t("dashboard.filters.to")}</span>
            <input type="month" name="to" defaultValue={query.to || ""} className="min-h-10 rounded-lg border border-card-border px-2" />
          </label>
          <button type="submit" className="min-h-10 rounded-xl bg-[#1F2937] px-4 font-medium text-white hover:bg-[#111827]">{t("dashboard.filters.apply")}</button>
        </form>
      </AppCard>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard href={`/admin/reports/building-rent?${filterQuery}`} icon={Wallet} tone="green" label={t("dashboard.kpi.collected")} value={money(data.kpis.collected)} note={`${data.kpis.collectionRate}% ${t("common.of")} ${money(data.kpis.expected + data.kpis.arrears)}`} />
        <KpiCard href={`/admin/reports/building-rent?${filterQuery}`} icon={FilePlus2} tone="amber" label={t("dashboard.kpi.expected")} value={money(data.kpis.expected)} note={data.monthly[data.monthly.length - 1]?.label || ""} />
        <KpiCard href={`/admin/reports/arrears-aging?${filterQuery}`} icon={AlertTriangle} tone="rose" label={t("dashboard.kpi.outstanding")} value={money(data.kpis.outstanding)} note={<span className="inline-flex items-center gap-1">{data.kpis.tenantsWithArrears} <span className="lowercase">{t("dashboard.kpi.tenantsWithArrears")}</span> <ChevronRight className="h-3 w-3" /></span>} />
        <KpiCard href={`/admin/reports/building-rent?${filterQuery}`} icon={Percent} tone="blue" label={t("dashboard.kpi.collectionRate")} value={`${data.kpis.collectionRate}%`} note={`${money(data.kpis.collected)} ÷ ${money(data.kpis.expected + data.kpis.arrears)}`} />
        <KpiCard href="/admin/properties" icon={Building2} tone="teal" label={t("dashboard.kpi.occupancy")} value={`${data.kpis.occupancy}%`} note={`${data.kpis.occupied}/${data.kpis.units}`} />
        <KpiCard href="/admin/properties" icon={DoorOpen} tone="slate" label={t("dashboard.kpi.vacant")} value={String(data.kpis.vacant)} note={`${data.kpis.units} ${t("common.total")}`} />
        <KpiCard href={`/admin/reports/arrears-aging?${filterQuery}`} icon={Users} tone="violet" label={t("dashboard.kpi.tenantsWithArrears")} value={String(data.kpis.tenantsWithArrears)} note={t("common.view")} />
        <KpiCard href={`/admin/reports/tenant-rent?${filterQuery}`} icon={CreditCard} tone="green" label={t("dashboard.kpi.creditHeld")} value={money(data.kpis.creditHeld)} note={t("common.view")} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <AppCard title={t("dashboard.charts.monthly")} icon={BarChart3} tone="green">
          <CollectionChart data={data.monthly} />
        </AppCard>
        <AppCard title={t("dashboard.charts.byBuilding")} icon={Building2} tone="teal">
          <BuildingCollectionChart data={data.byBuilding} />
        </AppCard>
        <AppCard title={t("dashboard.charts.methods")} icon={CreditCard} tone="violet">
          <MethodSplitChart data={data.methods} />
        </AppCard>
        <AppCard title={t("dashboard.charts.aging")} icon={AlertTriangle} tone="rose">
          <AgingChart data={data.aging} />
        </AppCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <AppCard title={t("dashboard.lists.recentPayments")} icon={CreditCard} action={<Link href="/admin/payments" className="text-xs text-brand-700">{t("dashboard.lists.viewAll")}</Link>}>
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
        </AppCard>

        <AppCard title={t("dashboard.lists.pendingClaims")} icon={AlertTriangle} action={<Link href="/admin/payments" className="text-xs text-brand-700">{t("dashboard.lists.viewAll")}</Link>}>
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
        </AppCard>

        <AppCard title={t("dashboard.lists.topOverdue")} icon={Users} action={<Link href={`/admin/reports/arrears-aging?${filterQuery}`} className="text-xs text-brand-700">{t("dashboard.lists.viewAll")}</Link>}>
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
        </AppCard>

        <AppCard title={t("dashboard.lists.leasesEnding")} icon={DoorOpen}>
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
        </AppCard>
      </div>

      <AppCard title={t("common.actions")} icon={LayoutGrid} className="mt-4">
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
      </AppCard>
    </>
  );
}

/** Solid stat-card colors, matching the AppCard header tones. */
const SOLID = {
  green: "bg-[#358469]",
  amber: "bg-[#C97A1F]",
  rose: "bg-[#C05A50]",
  blue: "bg-[#4A6BC0]",
  violet: "bg-[#7B63B0]",
  teal: "bg-[#2E9089]",
  slate: "bg-[#6E645C]",
} as const;

function KpiCard({
  href,
  icon: Icon,
  tone = "green",
  label,
  value,
  note,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tone?: keyof typeof SOLID;
  label: string;
  value: string;
  note?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex h-[124px] min-w-0 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[14px] p-4 text-center text-white shadow-[0_1px_2px_rgba(82,60,35,0.06),0_10px_24px_-18px_rgba(82,60,35,0.35)] transition hover:-translate-y-0.5 hover:shadow-md",
        SOLID[tone]
      )}
    >
      <span className="z-10 inline-flex w-fit max-w-full items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide">
        <Icon className="h-2.5 w-2.5 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      <div className="z-10 min-w-0">
        <p className="truncate text-lg font-medium tracking-tight" title={value}>
          {value}
        </p>
        {note && <p className="mt-0.5 truncate text-[9px] text-white/75">{note}</p>}
      </div>
      <Icon className="pointer-events-none absolute -bottom-4 right-1 h-20 w-20 text-white/15" strokeWidth={1.2} aria-hidden />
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

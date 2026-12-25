export const dynamic = "force-dynamic";
import { Badge, PageTitle, Select, EmptyState } from "@/components/ui/primitives";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { AppCard } from "@/components/ui/app-card";
import { ViewToggle, resolveView } from "@/components/ui/view-toggle";
import { ClickableRow } from "@/components/ui/clickable-row";
import { InvoiceRowActions } from "@/modules/billing/components/invoice-row-actions";
import { Modal } from "@/components/ui/modal";
import { listInvoices } from "@/modules/billing/repository";
import { listTenancies, listTenantProfiles } from "@/modules/tenancies/repository";
import { listApartments, listBuildings } from "@/modules/properties/repository";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/money";
import { formatDateLocalized, formatMonthLabel } from "@/lib/format";
import { GenerateInvoiceForm } from "@/modules/billing/components/generate-invoice-form";
import { issueInvoiceAction } from "@/modules/billing/actions";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { FilePlus2, Filter, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";

const STATUSES = ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"];

const STATUS_TONE: Record<string, "green" | "red" | "amber" | "blue" | "slate"> = {
  PAID: "green",
  OVERDUE: "red",
  PARTIALLY_PAID: "amber",
  DRAFT: "slate",
  ISSUED: "blue",
  VOID: "slate",
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; apartmentId?: string; view?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const view = resolveView(query.view);
  const [allInvoices, tenancies, profiles, apartments, buildings, locale] = await Promise.all([
    listInvoices({}, user),
    listTenancies({}, user),
    listTenantProfiles(user),
    listApartments({}, user),
    listBuildings(user),
    getLocale(),
  ]);
  const active = tenancies.filter((tenancy: any) => tenancy.status === "ACTIVE");
  const tenancyById = new Map(tenancies.map((tenancy: any) => [String(tenancy._id), tenancy]));
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile]));
  const apartmentById = new Map(apartments.map((apartment: any) => [String(apartment._id), apartment]));
  const buildingById = new Map(buildings.map((building) => [String(building._id), building]));
  const apartmentLabel = (apartment: (typeof apartments)[number]) => `${buildingById.get(String(apartment.buildingId))?.name || ""} · ${apartment.unitCode || ""}`.trim();
  const apartmentOptions = [...apartments].sort((a, b) => apartmentLabel(a).localeCompare(apartmentLabel(b)));

  const needle = (query.q || "").trim().toLowerCase();
  const status = query.status || "";
  const apartmentId = query.apartmentId || "";
  const rows = allInvoices
    .filter((invoice: any) => {
      if (status && invoice.status !== status) return false;
      if (apartmentId && String(invoice.apartmentId) !== apartmentId) return false;
      if (!needle) return true;
      const tenancy: any = tenancyById.get(String(invoice.tenancyId));
      const profile: any = tenancy ? profileById.get(String(tenancy.tenantProfileId)) : null;
      const unit = apartmentById.get(String(invoice.apartmentId))?.unitCode || "";
      return `${profile?.fullName || ""} ${unit} ${invoice.invoiceNo || ""} ${invoice.period}`.toLowerCase().includes(needle);
    })
    .map((invoice: any) => {
      const tenancy: any = tenancyById.get(String(invoice.tenancyId));
      const profile: any = tenancy ? profileById.get(String(tenancy.tenantProfileId)) : null;
      return {
        invoice,
        id: String(invoice._id),
        tenancyId: String(invoice.tenancyId),
        tenant: profile?.fullName || "Tenant",
        unit: apartmentById.get(String(invoice.apartmentId))?.unitCode || "—",
        billDate: invoice.issuedAt || invoice.createdAt,
      };
    });

  const issueButton = (invoice: any) =>
    invoice.status === "DRAFT" ? (
      <form action={issueInvoiceAction}>
        <input type="hidden" name="invoiceId" value={String(invoice._id)} />
        <button className="text-xs font-medium text-brand-700 hover:underline">Issue</button>
      </form>
    ) : null;

  return (
    <>
      <PageTitle
        title="Billing"
        subtitle="Invoices and monthly generation"
        action={
          active.length === 0 ? undefined : (
            <Modal
              title="Generate invoice"
              description="Create a draft invoice for an active tenancy."
              trigger={<><FilePlus2 className="mr-2 h-4 w-4" /> Generate invoice</>}
            >
              <GenerateInvoiceForm tenancies={active.map((tenancy: any) => ({ id: String(tenancy._id), label: `${profileById.get(String(tenancy.tenantProfileId))?.fullName || "Tenant"} · ${apartmentById.get(String(tenancy.apartmentId))?.unitCode || ""}` }))} />
            </Modal>
          )
        }
      />

      <AppCard
        title="Filters"
        icon={Filter}
        className="mb-4"
        action={
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">{rows.length} of {allInvoices.length} invoices</span>
            <ViewToggle view={view} basePath="/admin/billing" params={{ q: query.q, status: query.status, apartmentId: query.apartmentId }} />
          </div>
        }
      >
        <form method="get" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_180px_auto_auto] xl:items-end">
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="text-xs text-ink-muted">Search</span>
            <input name="q" defaultValue={query.q || ""} placeholder="Tenant, unit, invoice no or month" className="min-h-10 w-full min-w-0 rounded-lg border border-card-border bg-white px-2" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-ink-muted">Apartment</span>
            <AutoSubmitSelect name="apartmentId" defaultValue={apartmentId}>
              <option value="">All apartments</option>
              {apartmentOptions.map((apartment) => (
                <option key={String(apartment._id)} value={String(apartment._id)}>{apartmentLabel(apartment)}</option>
              ))}
            </AutoSubmitSelect>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-ink-muted">Status</span>
            <AutoSubmitSelect name="status" defaultValue={status}>
              <option value="">All</option>
              {STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
            </AutoSubmitSelect>
          </label>
          <button type="submit" className="min-h-10 rounded-xl bg-[#1F2937] px-4 font-medium text-white hover:bg-[#111827]">Apply</button>
          <Link href="/admin/billing" className="flex min-h-10 items-center justify-center rounded-xl border border-card-border bg-white px-4 font-medium text-slate-700 hover:bg-slate-50">Reset</Link>
        </form>
      </AppCard>

      {rows.length === 0 ? (
        <EmptyState title="No invoices found" description="Generate invoices for active tenancies or clear the filters." />
      ) : (
        <>
          {view === "table" && (
            <div className="hidden md:block">
              <AppCard title="All invoices" icon={Receipt} action={<span className="text-xs text-slate-500">{rows.length} invoices</span>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-ink-muted">
                <tr className="border-b border-card-border">
                  <th className="py-2 pr-3 font-medium">Tenant & unit</th>
                  <th className="px-3 py-2 font-medium">Month</th>
                  <th className="px-3 py-2 font-medium">Invoice</th>
                  <th className="px-3 py-2 font-medium">Bill date</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                  <th className="px-3 py-2 text-right font-medium">Paid</th>
                  <th className="px-3 py-2 text-right font-medium">Balance</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="py-2 pl-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border/70">
                {rows.map((row) => (
                  <ClickableRow key={row.id} href={`/admin/billing/${row.id}`}>
                    <td className="max-w-44 truncate py-2 pr-3 font-medium"><Link href={`/admin/tenants/${row.tenancyId}`} className="hover:text-brand-700 hover:underline">{row.tenant}</Link><span className="ml-1 font-normal text-ink-muted">· {row.unit}</span></td>
                    <td className="whitespace-nowrap px-3 py-2">{formatMonthLabel(row.invoice.period, locale)}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                      <Link href={`/admin/billing/${row.id}`} className="text-brand-800 hover:underline">{row.invoice.invoiceNo}</Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-muted">{row.billDate ? formatDateLocalized(row.billDate, locale) : "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatMoney(row.invoice.total)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatMoney(row.invoice.paidAmount)}</td>
                    <td className={cn("whitespace-nowrap px-3 py-2 text-right tabular-nums", row.invoice.balance > 0 ? "text-danger" : "text-brand-700")}>{formatMoney(row.invoice.balance)}</td>
                    <td className="px-3 py-2"><Badge tone={STATUS_TONE[row.invoice.status] || "slate"}>{row.invoice.status}</Badge></td>
                    <td className="py-2 pl-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {issueButton(row.invoice)}
                        <InvoiceRowActions invoiceId={row.id} status={row.invoice.status} />
                      </div>
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
              </AppCard>
            </div>
          )}
          <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", view === "table" && "md:hidden")}>
          {rows.map((row) => (
            <AppCard
              key={row.id}
              icon={Receipt}
              title={
                <>
                  <Link href={`/admin/tenants/${row.tenancyId}`} className="block truncate hover:text-brand-700 hover:underline">{row.tenant}</Link>
                  <span className="block truncate text-xs font-normal text-ink-muted">Unit {row.unit}</span>
                </>
              }
              action={<Badge tone={STATUS_TONE[row.invoice.status] || "slate"}>{row.invoice.status}</Badge>}
              footer={
                <div className="flex items-center justify-between gap-2">
                  {row.invoice.status === "DRAFT" ? (
                    <form action={issueInvoiceAction}>
                      <input type="hidden" name="invoiceId" value={row.id} />
                      <button className="text-sm font-medium text-brand-700 hover:underline">Issue invoice</button>
                    </form>
                  ) : (
                    <span />
                  )}
                  <InvoiceRowActions invoiceId={row.id} status={row.invoice.status} />
                </div>
              }
            >
              <div className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Month</span>
                  <span className="font-medium">{formatMonthLabel(row.invoice.period, locale)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Invoice</span>
                  <span className="truncate font-mono text-xs"><Link href={`/admin/billing/${row.id}`} className="text-brand-800 hover:underline">{row.invoice.invoiceNo}</Link></span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Bill date</span>
                  <span>{row.billDate ? formatDateLocalized(row.billDate, locale) : "—"}</span>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-card-border pt-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-muted">Total</p>
                  <p className="truncate text-xs font-normal tabular-nums" title={formatMoney(row.invoice.total)}>{formatMoney(row.invoice.total)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-muted">Paid</p>
                  <p className="truncate text-xs font-normal tabular-nums" title={formatMoney(row.invoice.paidAmount)}>{formatMoney(row.invoice.paidAmount)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-muted">Balance</p>
                  <p className={cn("truncate text-xs font-normal tabular-nums", row.invoice.balance > 0 ? "text-danger" : "text-brand-700")} title={formatMoney(row.invoice.balance)}>
                    {formatMoney(row.invoice.balance)}
                  </p>
                </div>
              </div>
            </AppCard>
          ))}
          </div>
        </>
      )}
    </>
  );
}

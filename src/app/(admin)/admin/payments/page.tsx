export const dynamic = "force-dynamic";
import { PageTitle, Badge, EmptyState, Button } from "@/components/ui/primitives";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { AppCard } from "@/components/ui/app-card";
import { ViewToggle, type ListView } from "@/components/ui/view-toggle";
import { ClickableRow } from "@/components/ui/clickable-row";
import { Modal } from "@/components/ui/modal";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";
import { listTenancies } from "@/modules/tenancies/repository";
import { TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { formatMoneyLocalized, formatDateLocalized } from "@/lib/format";
import { RecordPaymentForm } from "@/modules/payments/components/record-payment-form";
import { ReversePaymentDialog } from "@/modules/payments/components/reverse-payment-dialog";
import { getPaymentSmsStatuses } from "@/modules/sms/service";
import { SmsStatusBadge } from "@/modules/sms/components/sms-status-badge";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Banknote, CreditCard, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";

const PAYMENT_TONE: Record<string, "green" | "amber" | "red" | "slate"> = {
  CONFIRMED: "green",
  PENDING_CONFIRMATION: "amber",
  REJECTED: "red",
  REVERSED: "red",
};

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; view?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const view: ListView = query.view === "cards" ? "cards" : "table";
  await connectDB();
  const [payments, tenancies, t, statusT, locale] = await Promise.all([
    PaymentModel.find(ownerFilter(user)).sort({ createdAt: -1 }).limit(200).lean(),
    listTenancies({}, user),
    getTranslations(),
    getTranslations("status"),
    getLocale(),
  ]);
  const [profiles, apartments] = await Promise.all([
    TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.tenantProfileId) } }).select("fullName").lean(),
    ApartmentModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.apartmentId) } }).select("unitCode").lean(),
  ]);
  const tenancyById = new Map(tenancies.map((tenancy: any) => [String(tenancy._id), tenancy]));
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile.fullName]));
  const unitById = new Map(apartments.map((apartment: any) => [String(apartment._id), apartment.unitCode]));
  const activeTenancies = tenancies.filter((tenancy: any) => tenancy.status === "ACTIVE");
  const labels = activeTenancies.map((tenancy: any) => ({
    id: String(tenancy._id),
    label: `${profileById.get(String(tenancy.tenantProfileId)) || "Tenant"} · ${unitById.get(String(tenancy.apartmentId)) || ""}`,
  }));
  const smsStatuses = await getPaymentSmsStatuses(payments.map((payment: any) => String(payment._id)));
  const money = (value: number) => formatMoneyLocalized(value, locale);

  const tenantOf = (payment: any) => {
    const tenancy: any = tenancyById.get(String(payment.tenancyId));
    return tenancy ? profileById.get(String(tenancy.tenantProfileId)) || "" : "";
  };
  const unitOf = (payment: any) => {
    const tenancy: any = tenancyById.get(String(payment.tenancyId));
    return tenancy ? unitById.get(String(tenancy.apartmentId)) || "" : "";
  };

  const needle = (query.q || "").trim().toLowerCase();
  const statusFilter = query.status || "";
  const pendingCount = payments.filter((payment: any) => payment.status === "PENDING_CONFIRMATION").length;
  const rows = payments.filter(
    (payment: any) =>
      (!needle ||
        `${tenantOf(payment)} ${unitOf(payment)} ${payment.receiptNo || ""} ${String(payment._id)} ${payment.reference || ""}`.toLowerCase().includes(needle)) &&
      (!statusFilter || payment.status === statusFilter)
  );

  const actionFor = (payment: any) =>
    payment.status === "PENDING_CONFIRMATION" ? (
      <Link href={`/admin/payments/${String(payment._id)}`} className="text-xs font-medium text-brand-700 hover:underline">
        {t("payments.detail.approveTitle")}
      </Link>
    ) : payment.status === "CONFIRMED" ? (
      <ReversePaymentDialog paymentId={String(payment._id)} receiptNo={payment.receiptNo} />
    ) : (
      <span className="text-xs text-ink-muted">—</span>
    );

  const editLink = (payment: any) => (
    <Link
      href={`/admin/payments/${String(payment._id)}`}
      aria-label="Edit payment"
      title="Edit payment"
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-surface text-slate-700 hover:bg-slate-50"
    >
      <Pencil className="h-3.5 w-3.5" />
    </Link>
  );

  return (
    <>
      <PageTitle
        title={t("payments.title")}
        subtitle={t("payments.subtitle")}
        action={
          activeTenancies.length === 0 ? undefined : (
            <Modal
              title={t("payments.recordTitle")}
              description={t("payments.recordDescription")}
              trigger={<><Banknote className="mr-2 h-4 w-4" /> {t("payments.record")}</>}
            >
              <RecordPaymentForm tenancies={labels} />
            </Modal>
          )
        }
      />

      <AppCard
        title="Recent payments"
        icon={CreditCard}
        action={
          <div className="flex items-center gap-3">
            <Link href="/admin/payments?status=PENDING_CONFIRMATION" className="text-xs font-medium text-brand-700 hover:underline">
              {t("payments.pendingReview")} ({pendingCount})
            </Link>
            <span className="text-xs text-slate-500">{rows.length} entries</span>
            <ViewToggle view={view} basePath="/admin/payments" params={{ q: query.q, status: query.status }} defaultView="table" />
          </div>
        }
      >
        <form method="get" className="mb-4 flex flex-wrap items-center gap-2">
          {view === "cards" && <input type="hidden" name="view" value="cards" />}
          <input
            name="q"
            defaultValue={query.q || ""}
            placeholder="Tenant, unit, receipt no or payment id"
            className="min-h-9 min-w-48 flex-1 rounded-lg border border-card-border bg-white px-2 text-sm"
          />
          <AutoSubmitSelect name="status" defaultValue={statusFilter}>
            <option value="">{t("payments.allStatuses")}</option>
            {["PENDING_CONFIRMATION", "CONFIRMED", "REJECTED", "REVERSED"].map((value) => (
              <option key={value} value={value}>{statusT(value as never)}</option>
            ))}
          </AutoSubmitSelect>
          <Button type="submit" variant="secondary" className="min-h-9 px-3 py-1.5 text-xs">Search</Button>
          {needle && <Link href={`/admin/payments${view === "cards" ? "?view=cards" : ""}`} className="text-xs text-brand-700 hover:underline">Reset</Link>}
        </form>

        {rows.length === 0 ? (
          <EmptyState title={t("payments.noPayments")} />
        ) : (
          <>
            {view === "table" && (
              <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-ink-muted">
                <tr className="border-b border-card-border">
                  <th className="py-2 pr-3 font-medium">Tenant & unit</th>
                  <th className="px-3 py-2 font-medium">Receipt / ID</th>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Method</th>
                  <th className="px-3 py-2 font-medium">SMS</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                  <th className="py-2 pl-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border/70">
                {rows.map((payment: any) => (
                  <ClickableRow key={String(payment._id)} href={`/admin/payments/${String(payment._id)}`} className="align-middle">
                    <td className="max-w-44 truncate py-2 pr-3 font-medium">
                      <Link href={`/admin/tenants/${String(payment.tenancyId)}`} className="hover:text-brand-700 hover:underline">{tenantOf(payment) || "Tenant"}</Link>
                      <span className="ml-1 font-normal text-ink-muted">· {unitOf(payment) || "—"}</span>
                    </td>
                    <td className="px-3 py-2">
                      <Link href={`/admin/payments/${String(payment._id)}`} className="whitespace-nowrap font-medium text-brand-800 hover:underline">
                        {payment.receiptNo || `ID ${String(payment._id).slice(-6)}`}
                      </Link>
                      {payment.receiptNo && (
                        <a href={`/api/payments/${payment._id}/receipt.pdf`} className="ml-2 text-xs text-brand-700 hover:underline">Receipt</a>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-muted">{formatDateLocalized(payment.paidAt, locale)}</td>
                    <td className="px-3 py-2 text-xs">{String(payment.method).replace("_", " ")}</td>
                    <td className="px-3 py-2"><SmsStatusBadge status={smsStatuses.get(String(payment._id))} /></td>
                    <td className="px-3 py-2"><Badge tone={PAYMENT_TONE[payment.status] || "slate"}>{statusT(payment.status as never)}</Badge></td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">{money(payment.amount)}</td>
                    <td className="py-2 pl-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {editLink(payment)}
                        {actionFor(payment)}
                      </div>
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
              </div>
            )}
            <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", view === "table" && "md:hidden")}>
            {rows.map((payment: any) => (
              <AppCard
                key={String(payment._id)}
                icon={CreditCard}
                title={
                  <>
                    <Link href={`/admin/tenants/${String(payment.tenancyId)}`} className="block truncate hover:text-brand-700 hover:underline">{tenantOf(payment) || "Tenant"}</Link>
                    <span className="block truncate text-xs font-normal text-ink-muted">Unit {unitOf(payment) || "—"}</span>
                  </>
                }
                action={<Badge tone={PAYMENT_TONE[payment.status] || "slate"}>{statusT(payment.status as never)}</Badge>}
                footer={
                  <div className="flex items-center justify-between gap-2">
                    <SmsStatusBadge status={smsStatuses.get(String(payment._id))} />
                    <div className="flex items-center gap-2">
                      {editLink(payment)}
                      {actionFor(payment)}
                    </div>
                  </div>
                }
              >
                <div className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">Receipt</span>
                    <span className="truncate font-mono text-xs"><Link href={`/admin/payments/${String(payment._id)}`} className="text-brand-800 hover:underline">{payment.receiptNo || `ID ${String(payment._id).slice(-6)}`}</Link></span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">Date</span>
                    <span>{formatDateLocalized(payment.paidAt, locale)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">Method</span>
                    <span>{String(payment.method).replace("_", " ")}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-card-border pt-2">
                    <span className="text-ink-muted">Amount</span>
                    <span className={cn("font-semibold tabular-nums")}>{money(payment.amount)}</span>
                  </div>
                </div>
              </AppCard>
            ))}
            </div>
          </>
        )}
      </AppCard>
    </>
  );
}

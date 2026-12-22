export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageTitle, Card, CardContent, CardHeader, Badge } from "@/components/ui/primitives";
import { getCurrentUser } from "@/lib/current-user";
import { getPaymentDetail } from "@/modules/payments/service";
import { TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { formatDateLocalized, formatDateTimeDhaka, formatMoneyLocalized, formatMonthLabel } from "@/lib/format";
import { ApproveClaimForm, InvoiceLinkPanel, RejectClaimForm, ReversePaymentForm } from "@/modules/payments/components/payment-claim-forms";
import Link from "next/link";

export default async function PaymentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  let detail;
  try {
    detail = await getPaymentDetail(id, user);
  } catch {
    notFound();
  }
  const { payment, tenancy, allocations, invoiceById, openInvoices, links } = detail;
  const [profile, apartment, t, statusT, locale] = await Promise.all([
    TenantProfileModel.findById((tenancy as any)?.tenantProfileId).lean(),
    ApartmentModel.findById((tenancy as any)?.apartmentId).lean(),
    getTranslations("payments.detail"),
    getTranslations("status"),
    getLocale(),
  ]);
  const money = (value: number) => formatMoneyLocalized(value, locale);
  const statusTone = payment.status === "CONFIRMED" ? "green" : payment.status === "PENDING_CONFIRMATION" ? "amber" : payment.status === "REJECTED" ? "red" : "slate";

  return (
    <>
      <PageTitle
        title={t("title", { receipt: payment.receiptNo || String(payment._id).slice(-6) })}
        subtitle={`${(profile as any)?.fullName || "Tenant"} · ${(apartment as any)?.unitCode || "—"}`}
        action={
          payment.status === "CONFIRMED" ? (
            <a href={`/api/payments/${id}/receipt.pdf`} className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium">
              Receipt PDF
            </a>
          ) : undefined
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{t("allocations")}</h2>
              <Badge tone={statusTone}>{statusT(payment.status)}</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                <Info label={t("receiptNo")} value={payment.receiptNo || "—"} />
                <Info label={t("method")} value={String(payment.method).replace("_", " ")} />
                <Info label="Amount" value={money(payment.amount)} />
                <Info label={t("paidAt")} value={formatDateTimeDhaka(payment.paidAt, locale)} />
                <Info label={t("reference")} value={payment.reference || "—"} />
                <Info label={t("source")} value={payment.source || "ADMIN"} />
                <Info label={t("creditHeld")} value={money(payment.creditAmount || 0)} />
                <Info label={t("recordedBy")} value={payment.recordedBy ? String(payment.recordedBy).slice(-6) : "—"} />
              </dl>
              {payment.note && <p className="text-xs text-slate-500">{t("note")}: {payment.note}</p>}
              {payment.receiptSnapshot?.allocations?.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
                  <p className="mb-1 font-medium text-slate-700">{t("allocations")}</p>
                  {payment.receiptSnapshot.allocations.map((allocation: any, index: number) => (
                    <div key={index} className="flex justify-between gap-2 py-0.5">
                      <span>{allocation.period || allocation.invoiceNo}</span>
                      <span className="font-medium">{money(allocation.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 pt-3">
                {allocations.length === 0 ? <p className="text-sm text-slate-500">{t("noAllocations")}</p> : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {allocations.map((allocation: any) => {
                      const invoice: any = invoiceById.get(String(allocation.invoiceId));
                      return (
                        <li key={String(allocation._id)} className="flex items-center justify-between gap-3 py-2">
                          <div>
                            <p className="font-medium">{invoice ? formatMonthLabel(invoice.period, locale) : String(allocation.invoiceId).slice(-6)}</p>
                            <p className="text-xs text-slate-500">{allocation.source} · {invoice?.status}</p>
                          </div>
                          <span className="font-medium">{money(allocation.amount)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          {payment.status === "PENDING_CONFIRMATION" && (
            <Card>
              <CardHeader><h2 className="font-semibold">{t("approveTitle")}</h2></CardHeader>
              <CardContent className="space-y-5">
                <ApproveClaimForm
                  paymentId={id}
                  amountMinor={payment.amount}
                  invoices={openInvoices.map((invoice: any) => ({
                    id: String(invoice._id),
                    period: invoice.period,
                    dueDate: invoice.dueDate ? new Date(invoice.dueDate).toISOString() : undefined,
                    balance: invoice.balance,
                  }))}
                />
                <RejectClaimForm paymentId={id} />
              </CardContent>
            </Card>
          )}

          {payment.status === "CONFIRMED" && (
            <Card>
              <CardHeader><h2 className="font-semibold">{t("reverse")}</h2></CardHeader>
              <CardContent>
                <ReversePaymentForm paymentId={id} />
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader><h2 className="font-semibold">{t("title", { receipt: payment.receiptNo || "—" })}</h2></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Info label="Tenant" value={<Link href={`/admin/tenants/${String(tenancy?._id)}`} className="text-brand-700 hover:underline">{(profile as any)?.fullName || "Tenant"}</Link>} />
              <Info label="Unit" value={(apartment as any)?.unitCode || "—"} />
              <Info label={t("status")} value={<Badge tone={statusTone}>{statusT(payment.status)}</Badge>} />
              <Info label={t("paidAt")} value={payment.paidAt ? formatDateLocalized(payment.paidAt, locale) : "—"} />
            </CardContent>
          </Card>

          {payment.status === "CONFIRMED" && (
            <Card>
              <CardHeader><h2 className="font-semibold">{t("title", { receipt: payment.receiptNo || "—" })}</h2></CardHeader>
              <CardContent>
                <InvoiceLinkPanel
                  paymentId={id}
                  links={links.map((link: any) => ({
                    id: String(link._id),
                    expiresAt: new Date(link.expiresAt).toISOString(),
                    revokedAt: link.revokedAt ? new Date(link.revokedAt).toISOString() : undefined,
                    viewCount: link.viewCount || 0,
                    lastViewedAt: link.lastViewedAt ? new Date(link.lastViewedAt).toISOString() : undefined,
                  }))}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 font-medium text-slate-900">{value}</dd>
    </div>
  );
}

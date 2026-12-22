export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { getLocale, getTranslations } from "next-intl/server";
import { getTenancyStatement } from "@/modules/payments/service";
import { PaymentSummaryCard } from "@/modules/payments/components/payment-summary-card";
import { TenancyMonthsTable } from "@/modules/payments/components/tenancy-months-table";
import { LedgerStatement } from "@/modules/payments/components/ledger-statement";
import { TenantPaymentBanner } from "@/modules/payments/components/tenant-payment-banner";
import { SubmitClaimForm } from "@/modules/payments/components/submit-claim-form";
import { getPaymentSmsStatuses } from "@/modules/sms/service";
import { SmsStatusBadge } from "@/modules/sms/components/sms-status-badge";
import { formatDateTimeDhaka, formatMoneyLocalized } from "@/lib/format";
import { Plus } from "lucide-react";

export default async function TenantPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; from?: string; to?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const filter = await searchParams;
  await connectDB();
  const [payments, statement, t, statusT, locale] = await Promise.all([
    PaymentModel.find({ tenancyId: user.tenancyId }).sort({ paidAt: -1 }).lean(),
    getTenancyStatement(user.tenancyId, user, {
      type: filter.type || undefined,
      from: filter.from ? new Date(`${filter.from}T00:00:00`) : undefined,
      to: filter.to ? new Date(`${filter.to}T23:59:59`) : undefined,
    }),
    getTranslations(),
    getTranslations("status"),
    getLocale(),
  ]);
  // Tenants only see the SMS state of their own payments, never the SMS log.
  const smsStatuses = await getPaymentSmsStatuses(payments.map((payment: any) => String(payment._id)));

  return (
    <>
      <PageTitle
        title={t("tenant.myPayments")}
        subtitle={t("tenant.myPaymentsSubtitle")}
        action={
          <Modal title={t("payments.claimTitle")} description={t("payments.claimDescription")} trigger={<><Plus className="mr-2 h-4 w-4" /> {t("payments.claimSubmit")}</>}>
            <SubmitClaimForm />
          </Modal>
        }
      />

      <div className="space-y-5">
        <TenantPaymentBanner statement={statement} />
        <PaymentSummaryCard statement={statement} />

        <Card>
          <CardContent className="space-y-6">
            <TenancyMonthsTable statement={statement} />
            <div className="border-t border-slate-100 pt-5">
              <LedgerStatement statement={statement} tenancyId={user.tenancyId} filter={filter} />
            </div>
          </CardContent>
        </Card>

        <div>
          <h2 className="mb-3 font-semibold">{t("payments.history")}</h2>
          <div className="space-y-3">
            {payments.length === 0 ? (
              <Card><CardContent className="p-5 text-sm text-slate-600">{t("payments.noHistory")}</CardContent></Card>
            ) : payments.map((payment: any) => (
              <Card key={String(payment._id)}>
                <CardContent className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{t(`methods.${payment.method}` as never)} · {formatDateTimeDhaka(payment.paidAt, locale)}</p>
                    <p className="text-xs text-slate-500">{payment.receiptNo || payment.reference || ""}</p>
                    {payment.status === "CONFIRMED" && payment.receiptNo && (
                      <a href={`/api/payments/${payment._id}/receipt.pdf`} className="mt-1 inline-block text-xs text-brand-700">
                        {t("payments.downloadReceipt")}
                      </a>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatMoneyLocalized(payment.amount, locale)}</p>
                    <div className="mt-1 flex flex-wrap justify-end gap-1">
                      <Badge tone={payment.status === "CONFIRMED" ? "green" : payment.status === "REJECTED" ? "red" : "amber"}>{statusT(payment.status)}</Badge>
                      {payment.status === "CONFIRMED" && <SmsStatusBadge status={smsStatuses.get(String(payment._id))} />}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, EmptyState, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";
import { listTenancies } from "@/modules/tenancies/repository";
import { TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { formatMoneyLocalized } from "@/lib/format";
import { RecordPaymentForm } from "@/modules/payments/components/record-payment-form";
import { reversePaymentFormAction } from "@/modules/payments/actions";
import { getPaymentSmsStatuses } from "@/modules/sms/service";
import { SmsStatusBadge } from "@/modules/sms/components/sms-status-badge";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Banknote, ChevronRight } from "lucide-react";

export default async function PaymentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const [payments, tenancies, t, statusT, locale] = await Promise.all([
    PaymentModel.find(ownerFilter(user)).sort({ createdAt: -1 }).limit(200).lean(),
    listTenancies({ status: "ACTIVE" }, user),
    getTranslations(),
    getTranslations("status"),
    getLocale(),
  ]);
  const [profiles, apartments] = await Promise.all([
    TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.tenantProfileId) } }).select("fullName").lean(),
    ApartmentModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.apartmentId) } }).select("unitCode").lean(),
  ]);
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile.fullName]));
  const unitById = new Map(apartments.map((apartment: any) => [String(apartment._id), apartment.unitCode]));
  const labels = tenancies.map((tenancy: any) => ({
    id: String(tenancy._id),
    label: `${profileById.get(String(tenancy.tenantProfileId)) || "Tenant"} · ${unitById.get(String(tenancy.apartmentId)) || ""}`,
  }));
  const smsStatuses = await getPaymentSmsStatuses(payments.map((payment: any) => String(payment._id)));
  const claims = payments.filter((payment: any) => payment.status === "PENDING_CONFIRMATION");
  const confirmed = payments.filter((payment: any) => payment.status === "CONFIRMED");
  const money = (value: number) => formatMoneyLocalized(value, locale);

  return (
    <>
      <PageTitle
        title={t("payments.title")}
        subtitle={t("payments.subtitle")}
        action={
          tenancies.length === 0 ? undefined : (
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

      <div className="space-y-6">
        <Card>
          <CardHeader><h2 className="font-semibold">{t("payments.claims")}</h2></CardHeader>
          <CardContent>
            {claims.length === 0 ? <EmptyState title={t("payments.noClaims")} /> : (
              <div className="space-y-2">
                {claims.map((payment: any) => (
                  <Link
                    key={String(payment._id)}
                    href={`/admin/payments/${String(payment._id)}`}
                    className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium">{money(payment.amount)} · {String(payment.method).replace("_", " ")}</p>
                      <p className="text-xs text-slate-500">{t("payments.detail.reference")}: {payment.reference || "—"} · {new Date(payment.paidAt).toLocaleString()}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                      {t("payments.detail.approveTitle")} <ChevronRight className="h-4 w-4" />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold">{t("payments.recent")}</h2></CardHeader>
          <CardContent>
            {confirmed.length === 0 ? <EmptyState title={t("payments.noPayments")} /> : (
              <div className="space-y-2">
                {confirmed.slice(0, 30).map((payment: any) => (
                  <div key={String(payment._id)} className="flex flex-col gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0">
                      <Link href={`/admin/payments/${String(payment._id)}`} className="font-medium text-brand-800 hover:underline">
                        {payment.receiptNo || String(payment._id).slice(-6)}
                      </Link>
                      <span className="ml-2 text-xs text-slate-500">{new Date(payment.paidAt).toLocaleDateString()} · {String(payment.method).replace("_", " ")}</span>
                      {payment.receiptNo && <a href={`/api/payments/${payment._id}/receipt.pdf`} className="ml-2 text-xs text-brand-700 hover:underline">PDF</a>}
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <SmsStatusBadge status={smsStatuses.get(String(payment._id))} />
                      <Badge tone="green">{statusT("CONFIRMED")}</Badge>
                      <span className="font-medium">{money(payment.amount)}</span>
                      <form action={reversePaymentFormAction} className="flex items-center gap-2">
                        <input type="hidden" name="paymentId" value={String(payment._id)} />
                        <input name="reason" placeholder={t("payments.detail.reverseReason")} className="w-32 rounded-lg border border-slate-200 px-2 py-1 text-xs" />
                        <button className="text-xs font-medium text-red-700 hover:underline">{t("payments.detail.reverse")}</button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

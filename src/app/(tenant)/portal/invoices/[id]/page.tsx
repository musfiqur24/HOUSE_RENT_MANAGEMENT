import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/current-user";
import { getInvoice } from "@/modules/billing/repository";
import { PaymentModel } from "@/modules/billing/model";
import { PaymentAllocationModel } from "@/modules/payments/model";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { formatDateLocalized } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function TenantInvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user?.tenancyId) notFound();
  const { id } = await params;
  const invoice: any = await getInvoice(id);
  if (!invoice || String(invoice.tenancyId) !== user.tenancyId) notFound();

  const [allocations, t] = await Promise.all([
    PaymentAllocationModel.find({ invoiceId: id, reversedAt: { $exists: false } }).sort({ createdAt: 1 }).lean(),
    getTranslations(),
  ]);
  const payments = await PaymentModel.find({ _id: { $in: allocations.map((allocation: any) => allocation.paymentId).filter(Boolean) } })
    .select("receiptNo paidAt method")
    .lean();
  const paymentById = new Map(payments.map((payment: any) => [String(payment._id), payment]));
  const paidFromAdvance = allocations.filter((allocation: any) => allocation.source === "CREDIT").reduce((sum: number, allocation: any) => sum + allocation.amount, 0);

  return (
    <>
      <PageTitle
        title={`${t("billing.invoices")} · ${invoice.period}`}
        subtitle={invoice.invoiceNo}
        action={<a href={`/api/invoices/${id}/pdf`} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium">{t("common.downloadPdf")}</a>}
      />
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <Badge tone={invoice.status === "PAID" ? "green" : invoice.status === "OVERDUE" ? "red" : invoice.status === "PARTIALLY_PAID" ? "amber" : "blue"}>
              {t(`status.${invoice.status}` as never)}
            </Badge>
            <span className="text-sm text-slate-600">{t("billing.dueDate")}: {new Date(invoice.dueDate).toLocaleDateString()}</span>
          </div>
          {invoice.lineItems.map((line: any, i: number) => (
            <div key={i} className="flex items-center justify-between border-b border-slate-100 py-2 text-sm">
              <span>{line.name}</span><span className="font-medium">{formatMoney(line.amount)}</span>
            </div>
          ))}
          <div className="pt-2 text-sm">
            <div className="flex justify-between py-1"><span className="text-slate-600">{t("common.total")}</span><span className="font-semibold">{formatMoney(invoice.total)}</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-600">{t("payments.months.paid")}</span><span>{formatMoney(invoice.paidAmount)}</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-600">{t("payments.months.creditApplied")}</span><span>{formatMoney(paidFromAdvance)}</span></div>
            <div className="flex justify-between py-1"><span className="font-semibold">{t("payments.months.balance")}</span><span className="font-semibold">{formatMoney(invoice.balance)}</span></div>
          </div>

          <div className="border-t border-slate-100 pt-3 text-sm">
            <p className="mb-2 font-medium">{t("payments.months.allocatedFrom")}</p>
            {allocations.length === 0 ? (
              <p className="text-xs text-slate-500">{t("payments.detail.noAllocations")}</p>
            ) : (
              <ul className="space-y-1.5">
                {allocations.map((allocation: any) => {
                  const payment: any = allocation.paymentId ? paymentById.get(String(allocation.paymentId)) : null;
                  return (
                    <li key={String(allocation._id)} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600">
                        {allocation.source === "CREDIT"
                          ? t("payments.months.creditApplied")
                          : t("payments.months.paymentRef", { receipt: payment?.receiptNo || "—" })}
                        {payment?.paidAt ? ` · ${formatDateLocalized(payment.paidAt, "en")}` : ""}
                      </span>
                      <span className="font-medium">{formatMoney(allocation.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}

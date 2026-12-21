import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";
import { getInvoice } from "@/modules/billing/repository";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function TenantInvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user?.tenancyId) notFound();
  const { id } = await params;
  const invoice: any = await getInvoice(id);
  if (!invoice || String(invoice.tenancyId) !== user.tenancyId) notFound();

  return (
    <>
      <PageTitle
        title={`Invoice ${invoice.period}`}
        subtitle={invoice.invoiceNo}
        action={<a href={`/api/invoices/${id}/pdf`} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium">Download PDF</a>}
      />
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <Badge tone={invoice.status === "PAID" ? "green" : invoice.status === "OVERDUE" ? "red" : "amber"}>{invoice.status}</Badge>
            <span className="text-sm text-slate-600">Due {new Date(invoice.dueDate).toLocaleDateString()}</span>
          </div>
          {invoice.lineItems.map((line: any, i: number) => (
            <div key={i} className="flex items-center justify-between border-b border-slate-100 py-2 text-sm">
              <span>{line.name}</span><span className="font-medium">{formatMoney(line.amount)}</span>
            </div>
          ))}
          <div className="pt-2 text-sm">
            <div className="flex justify-between py-1"><span className="text-slate-600">Total</span><span className="font-semibold">{formatMoney(invoice.total)}</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-600">Paid</span><span>{formatMoney(invoice.paidAmount)}</span></div>
            <div className="flex justify-between py-1"><span className="font-semibold">Balance</span><span className="font-semibold">{formatMoney(invoice.balance)}</span></div>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

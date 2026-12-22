import { notFound, redirect } from "next/navigation";
import { PageTitle, Card, CardContent, CardHeader, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { getInvoice } from "@/modules/billing/repository";
import { issueInvoiceAction } from "@/modules/billing/actions";
import { VariableAmountForm, AdjustmentForm } from "@/modules/billing/components/invoice-forms";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const invoice: any = await getInvoice(id, user);
  if (!invoice) notFound();
  return (
    <>
      <PageTitle
        title={`Invoice ${invoice.invoiceNo || String(invoice._id).slice(-6)}`}
        subtitle={`Period ${invoice.period}`}
        action={
          <div className="flex flex-wrap gap-2">
            {invoice.status === "DRAFT" && (
              <Modal
                title="Edit draft invoice"
                description="Set variable utility amounts or apply an adjustment."
                size="lg"
                trigger="Edit draft"
              >
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">Variable utilities</h3>
                    {invoice.lineItems.filter((l: any) => l.type === "VARIABLE").length === 0 && <p className="text-sm text-slate-500">No variable charges on this invoice.</p>}
                    {invoice.lineItems.filter((l: any) => l.type === "VARIABLE").map((l: any) => (
                      <VariableAmountForm key={l.name} invoiceId={id} name={l.name} />
                    ))}
                  </div>
                  <div className="border-t border-slate-100 pt-6">
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">Adjustment</h3>
                    <AdjustmentForm invoiceId={id} />
                  </div>
                </div>
              </Modal>
            )}
            <a href={`/api/invoices/${id}/pdf`} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium transition hover:bg-slate-50">Download PDF</a>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader><h2 className="font-semibold">Line items</h2></CardHeader>
          <CardContent className="space-y-3">
            {invoice.lineItems.map((line: any, i: number) => (
              <div key={i} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <span>{line.name}{line.type === "VARIABLE" && <Badge>variable</Badge>}</span>
                <span className="font-medium">{formatMoney(line.amount)}</span>
              </div>
            ))}
            <div className="border-t border-slate-100 pt-3 text-sm">
              <Row label="Subtotal" value={formatMoney(invoice.subtotal)} />
              <Row label="Adjustments" value={formatMoney(invoice.adjustments || 0)} />
              <Row label="Total" value={formatMoney(invoice.total)} strong />
              <Row label="Paid" value={formatMoney(invoice.paidAmount)} />
              <Row label="Balance" value={formatMoney(invoice.balance)} strong />
            </div>
          </CardContent>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader><h2 className="font-semibold">Status</h2></CardHeader>
            <CardContent className="space-y-3">
              <Badge tone={invoice.status === "PAID" ? "green" : invoice.status === "OVERDUE" ? "red" : "amber"}>{invoice.status}</Badge>
              {invoice.status === "DRAFT" && (
                <form action={issueInvoiceAction}>
                  <input type="hidden" name="invoiceId" value={id} />
                  <button className="w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700">Issue invoice</button>
                </form>
              )}
              <p className="text-xs text-slate-500">Issued invoices are locked. Use the Edit draft action for utility amounts before issuing.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className={strong ? "font-semibold text-slate-900" : "text-slate-600"}>{label}</span>
      <span className={strong ? "font-semibold text-slate-900" : "text-slate-700"}>{value}</span>
    </div>
  );
}

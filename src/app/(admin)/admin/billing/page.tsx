export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { listInvoices } from "@/modules/billing/repository";
import { listTenancies } from "@/modules/tenancies/repository";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/money";
import { GenerateInvoiceForm } from "@/modules/billing/components/generate-invoice-form";
import { issueInvoiceAction } from "@/modules/billing/actions";
import { redirect } from "next/navigation";


export default async function BillingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [invoices, tenancies] = await Promise.all([listInvoices({}, user), listTenancies({}, user)]);
  const active = tenancies.filter((t: any) => t.status === "ACTIVE");
  return (
    <>
      <PageTitle title="Billing" subtitle="Invoices and monthly generation" />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div>
          {invoices.length === 0 ? <EmptyState title="No invoices yet" description="Generate invoices for active tenancies." /> : (
            <div className="space-y-3">
              {invoices.map((i: any) => (
                <Card key={String(i._id)}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <a href={`/admin/billing/${i._id}`} className="font-semibold hover:text-brand-700">{i.period} · {i.invoiceNo}</a>
                      <p className="text-sm text-slate-600">Total {formatMoney(i.total)} · Paid {formatMoney(i.paidAmount)} · Balance {formatMoney(i.balance)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={i.status === "PAID" ? "green" : i.status === "OVERDUE" ? "red" : "amber"}>{i.status}</Badge>
                      {i.status === "DRAFT" && <form action={issueInvoiceAction}><input type="hidden" name="invoiceId" value={String(i._id)} /><button className="text-sm text-brand-700">Issue</button></form>}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
        <Card>
          <CardHeader><h2 className="font-semibold">Generate invoice</h2></CardHeader>
          <CardContent><GenerateInvoiceForm tenancies={active.map((t: any) => ({ id: String(t._id), label: String(t._id).slice(-6) }))} /></CardContent>
        </Card>
      </div>
    </>
  );
}

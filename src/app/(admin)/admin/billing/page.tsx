export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, Badge, EmptyState } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { listInvoices } from "@/modules/billing/repository";
import { listTenancies } from "@/modules/tenancies/repository";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/money";
import { GenerateInvoiceForm } from "@/modules/billing/components/generate-invoice-form";
import { issueInvoiceAction } from "@/modules/billing/actions";
import { redirect } from "next/navigation";
import { FilePlus2 } from "lucide-react";


export default async function BillingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [invoices, tenancies] = await Promise.all([listInvoices({}, user), listTenancies({}, user)]);
  const active = tenancies.filter((t: any) => t.status === "ACTIVE");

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
              <GenerateInvoiceForm tenancies={active.map((t: any) => ({ id: String(t._id), label: String(t._id).slice(-6) }))} />
            </Modal>
          )
        }
      />

      {invoices.length === 0 ? <EmptyState title="No invoices yet" description="Generate invoices for active tenancies." /> : (
        <div className="grid gap-3 xl:grid-cols-2">
          {invoices.map((i: any) => (
            <Card key={String(i._id)} className="transition hover:border-brand-300 hover:shadow-md">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <a href={`/admin/billing/${i._id}`} className="font-semibold hover:text-brand-700">{i.period} · {i.invoiceNo}</a>
                  <p className="text-sm text-slate-600">Total {formatMoney(i.total)} · Paid {formatMoney(i.paidAmount)} · Balance {formatMoney(i.balance)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={i.status === "PAID" ? "green" : i.status === "OVERDUE" ? "red" : "amber"}>{i.status}</Badge>
                  {i.status === "DRAFT" && <form action={issueInvoiceAction}><input type="hidden" name="invoiceId" value={String(i._id)} /><button className="text-sm font-medium text-brand-700 hover:underline">Issue</button></form>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser } from "@/modules/tenancies/repository";
import { listInvoices } from "@/modules/billing/repository";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";


export default async function TenantInvoicesPage() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const invoices = await listInvoices({ tenancyId: user.tenancyId });
  return (
    <>
      <PageTitle title="Invoices" subtitle="Your monthly rent and utility invoices" />
      {invoices.length === 0 ? <Card><CardContent className="p-6 text-sm text-slate-600">No invoices yet.</CardContent></Card> : (
        <div className="space-y-3">
          {invoices.map((i: any) => (
            <Card key={String(i._id)}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div>
                  <a href={`/portal/invoices/${i._id}`} className="font-semibold hover:text-brand-700">{i.period}</a>
                  <p className="mt-1 text-xs text-slate-500">Due {new Date(i.dueDate).toLocaleDateString()}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatMoney(i.total)}</p>
                  <Badge tone={i.status === "PAID" ? "green" : i.status === "OVERDUE" ? "red" : "amber"}>{i.status}</Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

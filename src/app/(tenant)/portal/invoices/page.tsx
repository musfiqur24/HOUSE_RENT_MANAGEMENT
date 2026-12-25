export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser } from "@/modules/tenancies/repository";
import { listInvoices } from "@/modules/billing/repository";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import { Printer } from "lucide-react";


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
            <Card key={String(i._id)} className="relative">
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <a href={`/portal/invoices/${i._id}`} className="font-semibold text-slate-900 after:absolute after:inset-0 after:content-[''] hover:text-brand-700">{i.period}</a>
                  <p className="mt-1 text-xs text-slate-500">Due {new Date(i.dueDate).toLocaleDateString()}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatMoney(i.total)}</p>
                    <Badge tone={i.status === "PAID" ? "green" : i.status === "OVERDUE" ? "red" : "amber"}>{i.status}</Badge>
                  </div>
                  <a
                    href={`/api/invoices/${i._id}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Download PDF"
                    title="Download PDF"
                    className="relative z-10 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-slate-600 transition hover:text-brand-700"
                  >
                    <Printer className="h-4 w-4" />
                  </a>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { getActiveTenancyForUser } from "@/modules/tenancies/repository";
import { listInvoices } from "@/modules/billing/repository";
import { listAnnouncementsForTenant } from "@/modules/notifications/service";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/money";
import Link from "next/link";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";


export default async function TenantDashboard() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const tenancy = await getActiveTenancyForUser(user.sub);
  if (!tenancy) return null;
  const invoices = await listInvoices({ tenancyId: user.tenancyId, status: { $in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } });
  const due = invoices.reduce((s: number, i: any) => s + i.balance, 0);
  const next = invoices.sort((a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0];
  await connectDB();
  const lastPayment = await PaymentModel.findOne({ tenancyId: user.tenancyId, status: "CONFIRMED" }).sort({ paidAt: -1 }).lean();
  const announcements = await listAnnouncementsForTenant({ apartmentId: String((tenancy as any).apartmentId), startDate: new Date((tenancy as any).startDate), ownerId: (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined });

  return (
    <>
      <PageTitle title={`Hello, ${user.name}`} subtitle="Your rental overview" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">Total due</p><p className="mt-1 text-3xl font-semibold text-slate-900">{formatMoney(due)}</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">Next due date</p><p className="mt-1 text-2xl font-semibold text-slate-900">{next ? new Date(next.dueDate).toLocaleDateString() : "—"}</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">Monthly rent</p><p className="mt-1 text-2xl font-semibold">{formatMoney((tenancy as any).monthlyRent)}</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">Last payment</p><p className="mt-1 text-2xl font-semibold">{lastPayment ? formatMoney(lastPayment.amount) : "—"}</p></CardContent></Card>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between"><h2 className="font-semibold">Invoices</h2><Link className="text-sm text-brand-700" href="/portal/invoices">View all</Link></CardHeader>
          <CardContent>
            {invoices.length === 0 ? <EmptyState title="No dues" description="You are all caught up." /> : (
              <div className="space-y-2">
                {invoices.slice(0, 5).map((i: any) => (
                  <div key={String(i._id)} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                    <span>{i.period}</span>
                    <span className="font-medium">{formatMoney(i.balance)} <Badge tone={i.status === "OVERDUE" ? "red" : "amber"}>{i.status}</Badge></span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex items-center justify-between"><h2 className="font-semibold">Announcements</h2><Link className="text-sm text-brand-700" href="/portal/announcements">View all</Link></CardHeader>
          <CardContent>
            {announcements.length === 0 ? <EmptyState title="No announcements" /> : (
              <div className="space-y-3">
                {announcements.slice(0, 5).map((a: any) => (
                  <div key={String(a._id)}>
                    <p className="font-medium text-slate-900">{a.title}</p>
                    <p className="line-clamp-2 text-sm text-slate-600">{a.body}</p>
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

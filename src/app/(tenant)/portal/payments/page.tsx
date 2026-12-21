export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import { SubmitClaimForm } from "@/modules/payments/components/submit-claim-form";
import { getPaymentSmsStatuses } from "@/modules/sms/service";
import { SmsStatusBadge } from "@/modules/sms/components/sms-status-badge";


export default async function TenantPaymentsPage() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  await connectDB();
  const payments = await PaymentModel.find({ tenancyId: user.tenancyId }).sort({ paidAt: -1 }).lean();
  // Tenants only see the SMS state of their own payments, never the SMS log.
  const smsStatuses = await getPaymentSmsStatuses(payments.map((p: any) => String(p._id)));
  return (
    <>
      <PageTitle title="Payments" subtitle="Submit an offline payment claim or view your history" />
      <Card className="mb-6">
        <CardContent className="p-4"><SubmitClaimForm /></CardContent>
      </Card>
      <h2 className="mb-3 font-semibold">Payment history</h2>
      <div className="space-y-3">
        {payments.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">No payments recorded yet.</CardContent></Card> : payments.map((p: any) => (
          <Card key={String(p._id)}>
            <CardContent className="flex items-center justify-between p-4 text-sm">
              <div>
                <p className="font-medium">{p.method.replace("_", " ")} · {new Date(p.paidAt).toLocaleDateString()}</p>
                <p className="text-xs text-slate-500">{p.receiptNo || p.reference || ""}</p>
                {p.status === "CONFIRMED" && p.receiptNo && <a href={`/api/payments/${p._id}/receipt.pdf`} className="mt-1 inline-block text-xs text-brand-700">Download receipt</a>}
              </div>
              <div className="text-right">
                <p className="font-semibold">{formatMoney(p.amount)}</p>
                <div className="mt-1 flex flex-wrap justify-end gap-1">
                  <Badge tone={p.status === "CONFIRMED" ? "green" : p.status === "REJECTED" ? "red" : "amber"}>{p.status}</Badge>
                  {p.status === "CONFIRMED" && <SmsStatusBadge status={smsStatuses.get(String(p._id))} />}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}

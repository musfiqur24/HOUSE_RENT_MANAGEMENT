export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, EmptyState } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";
import { listTenancies } from "@/modules/tenancies/repository";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { formatMoney } from "@/lib/money";
import { RecordPaymentForm } from "@/modules/payments/components/record-payment-form";
import { approveClaimAction, rejectClaimAction, reversePaymentFormAction } from "@/modules/payments/actions";
import { getPaymentSmsStatuses } from "@/modules/sms/service";
import { SmsStatusBadge } from "@/modules/sms/components/sms-status-badge";
import { redirect } from "next/navigation";
import { Banknote } from "lucide-react";


export default async function PaymentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const [payments, tenancies] = await Promise.all([
    PaymentModel.find(ownerFilter(user)).sort({ createdAt: -1 }).limit(200).lean(),
    listTenancies({ status: "ACTIVE" }, user),
  ]);
  const smsStatuses = await getPaymentSmsStatuses(payments.map((p: any) => String(p._id)));
  const claims = payments.filter((p: any) => p.status === "PENDING_CONFIRMATION");
  const confirmed = payments.filter((p: any) => p.status === "CONFIRMED");

  return (
    <>
      <PageTitle
        title="Payments"
        subtitle="Record offline payments and confirm tenant claims"
        action={
          tenancies.length === 0 ? undefined : (
            <Modal
              title="Record a payment"
              description="Record cash, bank or mobile-wallet money received from a tenant."
              trigger={<><Banknote className="mr-2 h-4 w-4" /> Record payment</>}
            >
              <RecordPaymentForm tenancies={tenancies.map((t: any) => ({ id: String(t._id), label: String(t._id).slice(-6) }))} />
            </Modal>
          )
        }
      />

      <div className="space-y-6">
        <Card>
          <CardHeader><h2 className="font-semibold">Pending claims</h2></CardHeader>
          <CardContent>
            {claims.length === 0 ? <EmptyState title="No pending claims" /> : (
              <div className="space-y-2">
                {claims.map((p: any) => (
                  <div key={String(p._id)} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">{formatMoney(p.amount)} · {p.method.replace("_", " ")}</p>
                      <p className="text-xs text-slate-500">Ref: {p.reference || "—"} · {new Date(p.paidAt).toLocaleString()}</p>
                    </div>
                    <div className="flex gap-3">
                      <form action={approveClaimAction}><input type="hidden" name="paymentId" value={String(p._id)} /><button className="text-sm font-medium text-green-700 hover:underline">Approve</button></form>
                      <form action={rejectClaimAction}><input type="hidden" name="paymentId" value={String(p._id)} /><button className="text-sm font-medium text-red-700 hover:underline">Reject</button></form>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><h2 className="font-semibold">Recent payments</h2></CardHeader>
          <CardContent>
            {confirmed.length === 0 ? <EmptyState title="No payments yet" /> : (
              <div className="space-y-2">
                {confirmed.slice(0, 30).map((p: any) => (
                  <div key={String(p._id)} className="flex flex-col gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span>{new Date(p.paidAt).toLocaleDateString()} · {p.method.replace("_", " ")} · {p.receiptNo} {p.receiptNo && <a href={`/api/payments/${p._id}/receipt.pdf`} className="ml-2 text-brand-700 hover:underline">PDF</a>}</span>
                    <div className="flex items-center gap-3">
                      <SmsStatusBadge status={smsStatuses.get(String(p._id))} />
                      <span className="font-medium">{formatMoney(p.amount)}</span>
                      <form action={reversePaymentFormAction} className="flex items-center gap-2">
                        <input type="hidden" name="paymentId" value={String(p._id)} />
                        <input name="reason" placeholder="Reversal reason" className="w-32 rounded-lg border border-slate-200 px-2 py-1 text-xs" />
                        <button className="text-xs font-medium text-red-700 hover:underline">Reverse</button>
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

import { connectDB } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { runInTransaction } from "@/lib/transaction";
import { TenancyModel } from "@/modules/tenancies/model";
import { notifyUsers } from "@/modules/notifications/service";
import { postLedgerEntry } from "@/modules/ledger/service";
import { getSettings } from "@/modules/settings/service";
import { InvoiceModel, PaymentModel } from "./model";
import { generateMissingInvoicesForTenancy } from "./service";
import { ensureLedgerBackfill, syncOverdueInvoices } from "@/modules/payments/service";

/**
 * Cron job: backfills any missing draft invoices (from each active tenancy's
 * start month through the current month) for every active tenancy.
 * Lives outside `actions.ts` on purpose: exports of a "use server" module are
 * publicly callable server actions.
 */
export async function generateMonthlyInvoices(): Promise<number> {
  await connectDB();
  const active = await TenancyModel.find({ status: "ACTIVE" }).lean();
  let count = 0;
  for (const tenancy of active) {
    try {
      count += await generateMissingInvoicesForTenancy(String(tenancy._id));
    } catch (error) {
      console.error("[billing] invoice generation failed for tenancy", String(tenancy._id), error);
    }
  }
  return count;
}

/** Due-soon and overdue notifications, at most once per invoice. */
async function notifyDueInvoices(): Promise<number> {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const inThreeDays = new Date(today.getTime() + 3 * 86_400_000);
  let sent = 0;

  const dueSoon = await InvoiceModel.find({
    status: { $in: ["ISSUED", "PARTIALLY_PAID"] },
    balance: { $gt: 0 },
    dueDate: { $gte: today, $lte: inThreeDays },
    dueSoonNotifiedAt: { $exists: false },
  }).limit(200).lean();
  for (const invoice of dueSoon as any[]) {
    const tenancy: any = await TenancyModel.findById(invoice.tenancyId).lean();
    if (!tenancy) continue;
    await notifyUsers({
      userIds: [String(tenancy.userId)],
      type: "INVOICE_DUE_SOON",
      titleKey: "notifications.events.INVOICE_DUE_SOON.title",
      bodyKey: "notifications.events.INVOICE_DUE_SOON.body",
      params: { period: invoice.period, amount: formatMoney(invoice.balance), dueDate: new Date(invoice.dueDate).toLocaleDateString("en-GB") },
      title: "Invoice due soon",
      body: `Your ${invoice.period} invoice is due on ${new Date(invoice.dueDate).toLocaleDateString("en-GB")}.`,
      link: `/portal/invoices/${String(invoice._id)}`,
      ownerId: invoice.ownerId ? String(invoice.ownerId) : undefined,
      tenantScopeId: String(tenancy._id),
    });
    await InvoiceModel.updateOne({ _id: invoice._id, dueSoonNotifiedAt: { $exists: false } }, { $set: { dueSoonNotifiedAt: new Date() } });
    sent += 1;
  }

  const overdue = await InvoiceModel.find({
    status: { $in: ["OVERDUE", "PARTIALLY_PAID"] },
    balance: { $gt: 0 },
    dueDate: { $lt: today },
    overdueNotifiedAt: { $exists: false },
  }).limit(200).lean();
  for (const invoice of overdue as any[]) {
    const tenancy: any = await TenancyModel.findById(invoice.tenancyId).lean();
    if (!tenancy) continue;
    await notifyUsers({
      userIds: [String(tenancy.userId)],
      type: "INVOICE_OVERDUE",
      titleKey: "notifications.events.INVOICE_OVERDUE.title",
      bodyKey: "notifications.events.INVOICE_OVERDUE.body",
      params: { period: invoice.period, amount: formatMoney(invoice.balance) },
      title: "Invoice overdue",
      body: `Your ${invoice.period} invoice is overdue.`,
      link: `/portal/invoices/${String(invoice._id)}`,
      ownerId: invoice.ownerId ? String(invoice.ownerId) : undefined,
      tenantScopeId: String(tenancy._id),
    });
    await InvoiceModel.updateOne({ _id: invoice._id, overdueNotifiedAt: { $exists: false } }, { $set: { overdueNotifiedAt: new Date() } });
    sent += 1;
  }
  return sent;
}

/** Optional late fee from settings (defaults.lateFeePercent + graceDays), once per invoice. */
async function applyLateFees(): Promise<number> {
  const settings: any = await getSettings();
  const percent = Number(settings?.defaults?.lateFeePercent || 0);
  const graceDays = Number(settings?.defaults?.graceDays || 0);
  if (percent <= 0) return 0;
  const cutoff = new Date(Date.now() - graceDays * 86_400_000);
  const invoices = await InvoiceModel.find({
    status: { $in: ["OVERDUE", "PARTIALLY_PAID"] },
    balance: { $gt: 0 },
    dueDate: { $lt: cutoff },
    lateFeeAppliedAt: { $exists: false },
  }).limit(200).lean();

  let applied = 0;
  for (const invoice of invoices as any[]) {
    // A claim paid on or before the due date but still awaiting approval must not incur a late fee yet.
    const pendingOnTimeClaim = await PaymentModel.exists({
      tenancyId: invoice.tenancyId,
      status: "PENDING_CONFIRMATION",
      paidAt: { $lte: invoice.dueDate },
    });
    if (pendingOnTimeClaim) continue;
    const fee = Math.round((invoice.balance * percent) / 100);
    if (fee <= 0) continue;
    try {
      await runInTransaction(async (session) => {
        const fresh: any = await InvoiceModel.findOne({ _id: invoice._id, lateFeeAppliedAt: { $exists: false } }).session(session ?? null);
        if (!fresh) return;
        fresh.lineItems.push({ name: "Late fee", amount: fee, type: "ADJUSTMENT" });
        fresh.total += fee;
        fresh.balance += fee;
        fresh.lateFeeAppliedAt = new Date();
        await fresh.save(session ? { session } : {});
        await ensureLedgerBackfill(String(fresh.tenancyId), session);
        await postLedgerEntry(
          {
            ownerId: fresh.ownerId ? String(fresh.ownerId) : undefined,
            tenancyId: String(fresh.tenancyId),
            type: "ADJUSTMENT",
            debit: fee,
            refType: "Invoice",
            refId: String(fresh._id),
            note: `Late fee ${percent}% on ${fresh.period}`,
            idempotencyKey: `LATE_FEE:${String(fresh._id)}`,
          },
          session
        );
      });
      applied += 1;
    } catch (error) {
      console.error("[billing] late fee failed for invoice", String(invoice._id), error);
    }
  }
  return applied;
}

/** Cron entrypoint for overdue status, due-soon/overdue alerts and late fees. */
export async function runBillingMaintenance() {
  await connectDB();
  const statuses = await syncOverdueInvoices();
  const notified = await notifyDueInvoices();
  const lateFees = await applyLateFees();
  return { ...statuses, notified, lateFees };
}

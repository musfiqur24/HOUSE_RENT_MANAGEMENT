/**
 * Pure payment-allocation planning. No database access so it can be unit tested.
 * A payment is applied oldest-invoice-first (FIFO by due date, then period).
 * An admin override replaces FIFO for the listed invoices; anything not
 * allocated (including an override that asks for less than the payment)
 * becomes tenant credit.
 */

export type AllocatableInvoice = {
  id: string;
  period: string;
  dueDate: Date | string;
  balance: number;
};

export type AllocationOverride = { invoiceId: string; amount: number };

export type AllocationPlan = {
  allocations: Array<{ invoiceId: string; amount: number }>;
  credit: number;
};

function dueTime(value: Date | string) {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}

/** FIFO: oldest due date first, then oldest billing period. */
export function compareInvoicesFifo(a: AllocatableInvoice, b: AllocatableInvoice) {
  const byDue = dueTime(a.dueDate) - dueTime(b.dueDate);
  if (byDue !== 0) return byDue;
  if (a.period !== b.period) return a.period < b.period ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function planAllocation(input: {
  amount: number;
  invoices: AllocatableInvoice[];
  override?: AllocationOverride[];
  preferredInvoiceId?: string;
}): AllocationPlan {
  const amount = Math.round(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Payment amount must be positive");

  const sorted = [...input.invoices].sort(compareInvoicesFifo);
  if (input.preferredInvoiceId) {
    const index = sorted.findIndex((invoice) => invoice.id === input.preferredInvoiceId);
    if (index > 0) sorted.unshift(sorted.splice(index, 1)[0]);
  }
  const byId = new Map(sorted.map((invoice) => [invoice.id, invoice]));
  let remaining = amount;
  const allocations: Array<{ invoiceId: string; amount: number }> = [];

  if (input.override && input.override.length > 0) {
    for (const request of input.override) {
      const invoice = byId.get(request.invoiceId);
      if (!invoice) throw new Error(`Invoice ${request.invoiceId} does not belong to this tenancy`);
      const requested = Math.max(0, Math.round(request.amount));
      const applied = Math.min(requested, invoice.balance, remaining);
      if (applied > 0) {
        allocations.push({ invoiceId: invoice.id, amount: applied });
        remaining -= applied;
      }
    }
    return { allocations, credit: remaining };
  }

  for (const invoice of sorted) {
    if (remaining <= 0) break;
    const applied = Math.min(remaining, invoice.balance);
    if (applied > 0) {
      allocations.push({ invoiceId: invoice.id, amount: applied });
      remaining -= applied;
    }
  }
  return { allocations, credit: remaining };
}

export function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Tenant credit from ledger sources: payments not yet allocated minus credit applied. */
export function creditFromAllocations(paymentTotal: number, allocationTotal: number) {
  return Math.max(0, Math.round(paymentTotal - allocationTotal));
}

export function daysOverdue(dueDate: Date | string | undefined, now = new Date()) {
  if (!dueDate) return 0;
  const diff = startOfDay(now).getTime() - startOfDay(new Date(dueDate)).getTime();
  return diff > 0 ? Math.floor(diff / 86_400_000) : 0;
}

/** Invoice status after an allocation. PARTIALLY_PAID wins once any money is paid; OVERDUE only when nothing is paid past due. */
export function invoiceStatusAfterPayment(input: {
  total: number;
  paidAmount: number;
  balance: number;
  dueDate?: Date | string;
  now?: Date;
}): "PAID" | "PARTIALLY_PAID" | "OVERDUE" | "ISSUED" {
  const balance = Math.max(0, Math.round(input.balance));
  if (balance === 0) return "PAID";
  if (input.paidAmount > 0) return "PARTIALLY_PAID";
  if (daysOverdue(input.dueDate, input.now) > 0) return "OVERDUE";
  return "ISSUED";
}

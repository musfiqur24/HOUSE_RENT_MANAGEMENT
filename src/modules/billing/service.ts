import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, type Viewer } from "@/lib/access";
import { formatMoney, toMinor } from "@/lib/money";
import { monthKey } from "@/lib/utils";
import { runInTransaction } from "@/lib/transaction";
import { TenancyModel } from "@/modules/tenancies/model";
import { InvoiceModel } from "./model";
import { writeAudit } from "@/modules/audit/service";
import { notifyUsers } from "@/modules/notifications/service";
import { postLedgerEntry } from "@/modules/ledger/service";
import { applyCreditToInvoice, ensureLedgerBackfill } from "@/modules/payments/service";

export type InvoiceLine = { name: string; amount: number; type?: "FIXED" | "VARIABLE" | "ADJUSTMENT" };

/** Rent amount effective for a billing period (supports scheduled rent changes). */
function rentForPeriod(tenancy: any, period: string) {
  const [y, m] = period.split("-").map(Number);
  const periodStart = new Date(Date.UTC(y, m - 1, 1));
  const history = (tenancy.rentHistory || []).slice().sort((a: any, b: any) => new Date(a.effectiveFrom).getTime() - new Date(b.effectiveFrom).getTime());
  let rent = tenancy.baseRent || tenancy.monthlyRent;
  for (const entry of history) {
    if (new Date(entry.effectiveFrom) <= periodStart) rent = entry.amount;
  }
  return rent;
}

/** Charge template effective for a billing period (supports scheduled charge changes). */
function chargesForPeriod(tenancy: any, period: string) {
  const [y, m] = period.split("-").map(Number);
  const periodStart = new Date(Date.UTC(y, m - 1, 1));
  const history = (tenancy.chargeHistory || []).slice().sort((a: any, b: any) => new Date(a.effectiveFrom).getTime() - new Date(b.effectiveFrom).getTime());
  let charges = tenancy.chargeTemplate || [];
  for (const entry of history) {
    if (new Date(entry.effectiveFrom) <= periodStart && entry.charges?.length) charges = entry.charges;
  }
  return charges;
}

/** Generates a draft invoice for a tenancy/month. Idempotent on (tenancyId, period). */
export async function generateInvoice(input: { tenancyId: string; period?: string; actorId?: string; variableAmounts?: Record<string, number>; viewer?: Viewer }) {
  await connectDB();
  const tenancy = await TenancyModel.findById(input.tenancyId).lean();
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  if (input.viewer) assertOwner(input.viewer, (tenancy as any).ownerId);

  const period = input.period || monthKey(new Date());
  const existing = await InvoiceModel.findOne({ tenancyId: input.tenancyId, period }).lean();
  if (existing) return { invoice: existing, created: false };

  const lines: InvoiceLine[] = [{ name: "Rent", amount: rentForPeriod(tenancy, period), type: "FIXED" }];
  for (const c of chargesForPeriod(tenancy, period)) {
    if (c.type === "VARIABLE") {
      const amt = input.variableAmounts?.[c.name];
      lines.push({ name: c.name, amount: amt !== undefined ? toMinor(amt) : 0, type: "VARIABLE" });
    } else {
      lines.push({ name: c.name, amount: c.amount || 0, type: "FIXED" });
    }
  }
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const [y, m] = period.split("-").map(Number);
  const dueDate = new Date(Date.UTC(y, m - 1, Math.min(tenancy.dueDay || 10, 28)));

  let invoice;
  try {
    invoice = await InvoiceModel.create({
      ownerId: (tenancy as any).ownerId,
      tenancyId: input.tenancyId,
      apartmentId: tenancy.apartmentId,
      period,
      lineItems: lines,
      subtotal,
      adjustments: 0,
      total: subtotal,
      paidAmount: 0,
      balance: subtotal,
      status: "DRAFT",
      dueDate,
      invoiceNo: `${period}-${String(tenancy._id).slice(-6).toUpperCase()}`,
    });
  } catch (error: any) {
    // Concurrent generation: the unique (tenancyId, period) index picks one winner.
    if (error?.code === 11000) {
      const existing = await InvoiceModel.findOne({ tenancyId: input.tenancyId, period }).lean();
      if (existing) return { invoice: existing, created: false };
    }
    throw error;
  }
  if (input.actorId) {
    await writeAudit({ ownerId: (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined, actorId: input.actorId, action: "invoice.generate", entityType: "Invoice", entityId: String(invoice._id), after: { period, total: subtotal } });
  }
  return { invoice, created: true };
}

/** Issues a draft invoice, locks its line items, ledgers the debit, applies credit and notifies the tenant. */
export async function issueInvoice(actorId: string, invoiceId: string, viewer?: Viewer) {
  await connectDB();
  const pre: any = await InvoiceModel.findById(invoiceId).select("tenancyId ownerId").lean();
  if (!pre) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, pre.ownerId);
  const result = await runInTransaction(async (session) => {
    const existing: any = await InvoiceModel.findById(invoiceId).session(session ?? null);
    if (!existing) throw new AppError("Invoice not found", 404, "NOT_FOUND");
    if (viewer) assertOwner(viewer, existing.ownerId);
    if (existing.status !== "DRAFT") throw new AppError("Only draft invoices can be issued", 409, "INVALID_STATUS");
    const before = { status: existing.status };
    // Atomic transition: two concurrent issue clicks cannot both proceed.
    const invoice: any = await InvoiceModel.findOneAndUpdate(
      { _id: invoiceId, status: "DRAFT" },
      { $set: { status: "ISSUED", issuedAt: new Date() } },
      { returnDocument: "after", session: session ?? null }
    );
    if (!invoice) throw new AppError("Invoice was already issued", 409, "INVALID_STATUS");

    const ownerId = invoice.ownerId ? String(invoice.ownerId) : undefined;
    await ensureLedgerBackfill(String(invoice.tenancyId), session);
    await postLedgerEntry(
      {
        ownerId,
        tenancyId: String(invoice.tenancyId),
        date: invoice.issuedAt,
        type: "INVOICE",
        debit: invoice.total,
        refType: "Invoice",
        refId: String(invoice._id),
        note: `Invoice ${invoice.period}`,
        createdBy: actorId,
        idempotencyKey: `INVOICE:${String(invoice._id)}`,
      },
      session
    );
    const creditApplied = await applyCreditToInvoice(invoice, { tenancyId: String(invoice.tenancyId), ownerId, actorId }, session);
    await writeAudit(
      {
        ownerId,
        actorId,
        action: "invoice.issue",
        entityType: "Invoice",
        entityId: String(invoice._id),
        before,
        after: { status: invoice.status, creditApplied },
      },
      session
    );
    return { invoice, creditApplied };
  }, { lockKey: String(pre.tenancyId) });

  const tenancy: any = await TenancyModel.findById(result.invoice.tenancyId).lean();
  if (tenancy) {
    await notifyUsers({
      userIds: [String(tenancy.userId)],
      type: "INVOICE_ISSUED",
      titleKey: "notifications.events.INVOICE_ISSUED.title",
      bodyKey: "notifications.events.INVOICE_ISSUED.body",
      params: { period: result.invoice.period, amount: formatMoney(result.invoice.total) },
      title: `Invoice for ${result.invoice.period}`,
      body: `Your invoice of ${(result.invoice.total / 100).toFixed(2)} is ready.`,
      link: `/portal/invoices/${String(result.invoice._id)}`,
      ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
      tenantScopeId: String(tenancy._id),
    });
  }
  return result.invoice;
}

/** Records a variable utility amount on a draft invoice. */
export async function setVariableAmount(actorId: string, invoiceId: string, name: string, amountMinor: number, viewer?: Viewer) {
  await connectDB();
  const invoice = await InvoiceModel.findById(invoiceId);
  if (!invoice || invoice.status !== "DRAFT") throw new AppError("Draft invoice not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, (invoice as any).ownerId);
  const line = invoice.lineItems.find((l: any) => l.name === name);
  if (!line) throw new AppError("Charge not found", 404, "NOT_FOUND");
  line.amount = amountMinor;
  invoice.subtotal = invoice.lineItems.reduce((s: number, l: any) => s + l.amount, 0);
  invoice.total = invoice.subtotal + (invoice.adjustments || 0);
  invoice.balance = invoice.total - invoice.paidAmount;
  await invoice.save();
  await writeAudit({ actorId, action: "invoice.variable_amount", entityType: "Invoice", entityId: invoiceId, after: { name, amount: amountMinor } });
  return invoice;
}

/** Applies a discount/adjustment to a draft invoice. Negative means discount. */
export async function applyAdjustment(actorId: string, invoiceId: string, amountMinor: number, note: string, viewer?: Viewer) {
  await connectDB();
  const invoice = await InvoiceModel.findById(invoiceId);
  if (!invoice || invoice.status !== "DRAFT") throw new AppError("Draft invoice not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, (invoice as any).ownerId);
  const before = { adjustments: invoice.adjustments };
  invoice.adjustments = amountMinor;
  invoice.lineItems.push({ name: `Adjustment: ${note || "note"}`, amount: amountMinor, type: "ADJUSTMENT" });
  invoice.total = invoice.subtotal + invoice.adjustments;
  invoice.balance = invoice.total - invoice.paidAmount;
  await invoice.save();
  await writeAudit({ actorId, action: "invoice.adjustment", entityType: "Invoice", entityId: invoiceId, before, after: { adjustments: amountMinor, note } });
  return invoice;
}

/**
 * Voids an invoice. Nothing is erased: an issued invoice gets a balancing
 * REVERSAL ledger entry so the books stay correct. Invoices with payments
 * applied cannot be voided until those payments are reversed.
 */
export async function voidInvoice(actorId: string, invoiceId: string, viewer?: Viewer) {
  await connectDB();
  const pre: any = await InvoiceModel.findById(invoiceId).lean();
  if (!pre) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, pre.ownerId);

  return runInTransaction(async (session) => {
    const invoice: any = await InvoiceModel.findOne({ _id: invoiceId, status: { $nin: ["VOID", "PAID"] } }).session(session ?? null);
    if (!invoice) throw new AppError("Invoice not found or already void", 404, "NOT_FOUND");
    if (invoice.paidAmount > 0) throw new AppError("This invoice has payments applied. Reverse them first.", 409, "HAS_PAYMENTS");
    if (invoice.status !== "DRAFT") {
      await postLedgerEntry(
        {
          ownerId: invoice.ownerId ? String(invoice.ownerId) : undefined,
          tenancyId: String(invoice.tenancyId),
          type: "REVERSAL",
          credit: invoice.total,
          refType: "Invoice",
          refId: String(invoice._id),
          note: `Void invoice ${invoice.period}`,
          createdBy: actorId,
          idempotencyKey: `VOID:${String(invoice._id)}`,
        },
        session
      );
    }
    const before = { status: invoice.status };
    invoice.status = "VOID";
    await invoice.save(session ? { session } : {});
    await writeAudit({
      ownerId: invoice.ownerId ? String(invoice.ownerId) : undefined,
      actorId,
      action: "invoice.void",
      entityType: "Invoice",
      entityId: String(invoice._id),
      before,
      after: { status: "VOID" },
    });
    return invoice;
  }, { lockKey: String(pre.tenancyId) });
}

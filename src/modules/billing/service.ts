import type { ClientSession } from "mongoose";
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
import { invoiceStatusAfterPayment } from "@/modules/payments/allocation";

export type InvoiceLine = { name: string; amount: number; type?: "FIXED" | "VARIABLE" | "ADJUSTMENT"; entered?: boolean };

/** Rent amount effective for a billing period (supports scheduled rent changes). */
export function rentForPeriod(tenancy: any, period: string) {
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
export function chargesForPeriod(tenancy: any, period: string) {
  const [y, m] = period.split("-").map(Number);
  const periodStart = new Date(Date.UTC(y, m - 1, 1));
  const history = (tenancy.chargeHistory || []).slice().sort((a: any, b: any) => new Date(a.effectiveFrom).getTime() - new Date(b.effectiveFrom).getTime());
  let charges = tenancy.chargeTemplate || [];
  for (const entry of history) {
    if (new Date(entry.effectiveFrom) <= periodStart && entry.charges?.length) charges = entry.charges;
  }
  return charges;
}

/** Creates (or returns) the draft invoice for a tenancy/month, optionally inside a caller transaction. Idempotent on (tenancyId, period). */
export async function createDraftInvoice(
  tenancy: any,
  period: string,
  options: { variableAmounts?: Record<string, number>; actorId?: string; session?: ClientSession } = {}
) {
  const existing = await InvoiceModel.findOne({ tenancyId: tenancy._id, period }).session(options.session ?? null).lean();
  if (existing) return { invoice: existing, created: false };

  const lines: InvoiceLine[] = [{ name: "Rent", amount: rentForPeriod(tenancy, period), type: "FIXED" }];
  for (const c of chargesForPeriod(tenancy, period)) {
    if (c.type === "VARIABLE") {
      const amt = options.variableAmounts?.[c.name];
      const templateAmount = c.amount || 0;
      lines.push({
        name: c.name,
        amount: amt !== undefined ? toMinor(amt) : templateAmount,
        type: "VARIABLE",
        entered: amt !== undefined || templateAmount > 0,
      });
    } else {
      lines.push({ name: c.name, amount: c.amount || 0, type: "FIXED" });
    }
  }
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const [y, m] = period.split("-").map(Number);
  const dueDate = new Date(Date.UTC(y, m - 1, Math.min(tenancy.dueDay || 10, 28)));

  let invoice;
  try {
    invoice = (
      await InvoiceModel.create(
        [{
          ownerId: (tenancy as any).ownerId,
          tenancyId: tenancy._id,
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
        }],
        options.session ? { session: options.session } : {}
      )
    )[0];
  } catch (error: any) {
    // Concurrent generation: the unique (tenancyId, period) index picks one winner.
    if (error?.code === 11000) {
      const existing = await InvoiceModel.findOne({ tenancyId: tenancy._id, period }).session(options.session ?? null).lean();
      if (existing) return { invoice: existing, created: false };
    }
    throw error;
  }
  if (options.actorId) {
    await writeAudit(
      { ownerId: (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined, actorId: options.actorId, action: "invoice.generate", entityType: "Invoice", entityId: String(invoice._id), after: { period, total: subtotal } },
      options.session
    );
  }
  return { invoice, created: true };
}

/** Generates a draft invoice for a tenancy/month. Idempotent on (tenancyId, period). */
export async function generateInvoice(input: { tenancyId: string; period?: string; actorId?: string; variableAmounts?: Record<string, number>; viewer?: Viewer }) {
  await connectDB();
  const tenancy = await TenancyModel.findById(input.tenancyId).lean();
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  if (input.viewer) assertOwner(input.viewer, (tenancy as any).ownerId);
  return createDraftInvoice(tenancy, input.period || monthKey(new Date()), { variableAmounts: input.variableAmounts, actorId: input.actorId });
}

/**
 * Creates draft invoices for every month from the tenancy start through the
 * current month (capped at lease/move-out end), skipping months that already
 * have an invoice. Returns how many were newly created.
 */
export async function generateMissingInvoicesForTenancy(tenancyId: string): Promise<number> {
  await connectDB();
  const tenancy: any = await TenancyModel.findById(tenancyId).lean();
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  const endCap = tenancy.endDate ?? tenancy.leaseEndDate ?? null;
  const lastPeriod = endCap ? monthKey(new Date(endCap)) : monthKey(new Date());
  let period = monthKey(new Date(tenancy.startDate));
  let created = 0;
  while (period <= lastPeriod) {
    const result = await createDraftInvoice(tenancy, period, {});
    if (result.created) {
      created++;
      const complete = (result.invoice.lineItems || []).every((line: InvoiceLine) => line.type !== "VARIABLE" || line.entered);
      const actorId = tenancy.ownerId ? String(tenancy.ownerId) : "";
      if (complete && actorId) {
        try {
          await issueInvoiceInSession(actorId, String(result.invoice._id));
        } catch (error) {
          console.error("[billing] auto-issue failed", period, error);
        }
      }
    }
    const [y, m] = period.split("-").map(Number);
    period = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  }
  return created;
}

/**
 * Issues a draft inside an existing transaction: variable-entry guard, atomic
 * DRAFT→ISSUED transition, ledger debit, and held-credit application.
 */
export async function issueInvoiceInSession(actorId: string, invoiceId: string, session?: ClientSession) {
  const existing: any = await InvoiceModel.findById(invoiceId).session(session ?? null).lean();
  if (!existing) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  const unentered = (existing.lineItems || []).filter((line: InvoiceLine) => line.type === "VARIABLE" && !line.entered);
  if (unentered.length > 0) {
    throw new AppError(`Enter the variable amount for: ${unentered.map((line: InvoiceLine) => line.name).join(", ")}`, 400, "VARIABLE_NOT_ENTERED");
  }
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
      before: { status: "DRAFT" },
      after: { status: invoice.status, creditApplied },
    },
    session
  );
  return { invoice, creditApplied };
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
    const { invoice, creditApplied } = await issueInvoiceInSession(actorId, invoiceId, session ?? undefined);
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

/** Records a variable utility amount on a draft, or edits it on an issued invoice (ledger adjustment for the difference). */
export async function setVariableAmount(actorId: string, invoiceId: string, name: string, amountMinor: number, viewer?: Viewer) {
  await connectDB();
  const invoice = await InvoiceModel.findById(invoiceId);
  if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, (invoice as any).ownerId);
  if (!["DRAFT", "ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(invoice.status)) {
    throw new AppError("This invoice can no longer be edited", 409, "INVALID_STATUS");
  }
  const line = invoice.lineItems.find((l: any) => l.name === name);
  if (!line) throw new AppError("Charge not found", 404, "NOT_FOUND");
  const previousAmount = line.amount || 0;
  if (previousAmount === amountMinor && line.entered) return invoice;

  const wasDraft = invoice.status === "DRAFT";
  line.amount = amountMinor;
  line.entered = true;
  invoice.subtotal = (invoice.lineItems || []).filter((l: any) => l.type !== "ADJUSTMENT").reduce((s: number, l: any) => s + (l.amount || 0), 0);
  invoice.adjustments = (invoice.lineItems || []).filter((l: any) => l.type === "ADJUSTMENT").reduce((s: number, l: any) => s + (l.amount || 0), 0);
  invoice.total = invoice.subtotal + (invoice.adjustments || 0);
  invoice.balance = Math.max(0, invoice.total - (invoice.paidAmount || 0));
  if (!wasDraft) {
    invoice.status = invoiceStatusAfterPayment({
      total: invoice.total,
      paidAmount: invoice.paidAmount || 0,
      balance: invoice.balance,
      dueDate: invoice.dueDate,
    }) as typeof invoice.status;
  }
  await invoice.save();

  if (!wasDraft) {
    const diff = amountMinor - previousAmount;
    if (diff !== 0) {
      await postLedgerEntry({
        ownerId: (invoice as any).ownerId ? String((invoice as any).ownerId) : undefined,
        tenancyId: String(invoice.tenancyId),
        type: "ADJUSTMENT",
        debit: diff > 0 ? diff : 0,
        credit: diff < 0 ? -diff : 0,
        refType: "Invoice",
        refId: String(invoice._id),
        note: `${name} amount updated`,
        createdBy: actorId,
        idempotencyKey: `VAR_AMT:${String(invoice._id)}:${name}:${previousAmount}:${amountMinor}`,
      });
      const tenancy: any = await TenancyModel.findById(invoice.tenancyId).select("userId").lean();
      if (tenancy?.userId) {
        await notifyUsers({
          userIds: [String(tenancy.userId)],
          type: "INVOICE_UPDATED",
          title: `Invoice ${invoice.period} updated`,
          body: `${name} amount updated to ${formatMoney(amountMinor)}. New balance: ${formatMoney(invoice.balance)}`,
          link: `/portal/invoices/${String(invoice._id)}`,
          ownerId: (invoice as any).ownerId ? String((invoice as any).ownerId) : undefined,
          tenantScopeId: String(invoice.tenancyId),
        });
      }
    }
  }
  await writeAudit({ actorId, action: "invoice.variable_amount", entityType: "Invoice", entityId: invoiceId, after: { name, amount: amountMinor, previousAmount } });
  return invoice;
}

/** Adds an extra-money adjustment (negative = discount). On issued invoices this posts a ledger adjustment and notifies the tenant. */
export async function applyAdjustment(actorId: string, invoiceId: string, amountMinor: number, note: string, viewer?: Viewer) {
  await connectDB();
  const invoice = await InvoiceModel.findById(invoiceId);
  if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, (invoice as any).ownerId);
  if (!["DRAFT", "ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(invoice.status)) {
    throw new AppError("This invoice can no longer be adjusted", 409, "INVALID_STATUS");
  }
  const wasDraft = invoice.status === "DRAFT";
  const before = { adjustments: invoice.adjustments || 0 };
  invoice.lineItems.push({ name: `Adjustment: ${note || "note"}`, amount: amountMinor, type: "ADJUSTMENT" });
  invoice.adjustments = (invoice.lineItems || []).filter((l: any) => l.type === "ADJUSTMENT").reduce((s: number, l: any) => s + (l.amount || 0), 0);
  invoice.subtotal = (invoice.lineItems || []).filter((l: any) => l.type !== "ADJUSTMENT").reduce((s: number, l: any) => s + (l.amount || 0), 0);
  invoice.total = invoice.subtotal + invoice.adjustments;
  invoice.balance = Math.max(0, invoice.total - (invoice.paidAmount || 0));
  if (!wasDraft) {
    invoice.status = invoiceStatusAfterPayment({
      total: invoice.total,
      paidAmount: invoice.paidAmount || 0,
      balance: invoice.balance,
      dueDate: invoice.dueDate,
    }) as typeof invoice.status;
  }
  await invoice.save();

  if (!wasDraft && amountMinor !== 0) {
    await postLedgerEntry({
      ownerId: (invoice as any).ownerId ? String((invoice as any).ownerId) : undefined,
      tenancyId: String(invoice.tenancyId),
      type: "ADJUSTMENT",
      debit: amountMinor > 0 ? amountMinor : 0,
      credit: amountMinor < 0 ? -amountMinor : 0,
      refType: "Invoice",
      refId: String(invoice._id),
      note: `Adjustment: ${note || "note"}`,
      createdBy: actorId,
      idempotencyKey: `ADJ:${String(invoice._id)}:${before.adjustments}:${amountMinor}:${note || "note"}`,
    });
    const tenancy: any = await TenancyModel.findById(invoice.tenancyId).select("userId").lean();
    if (tenancy?.userId) {
      await notifyUsers({
        userIds: [String(tenancy.userId)],
        type: "INVOICE_ADJUSTED",
        title: `Invoice ${invoice.period} updated`,
        body: `Adjustment ${formatMoney(amountMinor)}: ${note || "note"}. New balance: ${formatMoney(invoice.balance)}`,
        link: `/portal/invoices/${String(invoice._id)}`,
        ownerId: (invoice as any).ownerId ? String((invoice as any).ownerId) : undefined,
        tenantScopeId: String(invoice.tenancyId),
      });
    }
  }
  await writeAudit({ actorId, action: "invoice.adjustment", entityType: "Invoice", entityId: invoiceId, before, after: { adjustments: invoice.adjustments, amount: amountMinor, note } });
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

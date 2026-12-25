import type { ClientSession } from "mongoose";
import { Types } from "mongoose";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, type Viewer } from "@/lib/access";
import { runInTransaction } from "@/lib/transaction";
import { env } from "@/lib/env";
import { formatMoney } from "@/lib/money";
import { PaymentModel, InvoiceModel } from "@/modules/billing/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { UserModel } from "@/modules/auth/model";
import { writeAudit } from "@/modules/audit/service";
import { notifyUsers, notifyAdmins } from "@/modules/notifications/service";
import { queuePaymentReceivedSms } from "@/modules/sms/service";
import { postLedgerEntry, hasLedgerEntries, listLedgerEntries, summarizeLedger } from "@/modules/ledger/service";
import { CounterModel, PaymentAllocationModel, InvoiceAccessTokenModel } from "./model";
import { planAllocation, invoiceStatusAfterPayment, daysOverdue, startOfDay, creditFromAllocations, type AllocationOverride } from "./allocation";
import { chargesForPeriod, createDraftInvoice, issueInvoiceInSession } from "@/modules/billing/service";
import { monthKey } from "@/lib/utils";
import { BLOCKING_TRANSACTION_STATUSES, isDuplicateTransaction, normalizeTransactionReference } from "./transaction-reference";

const sessionOptions = (session?: ClientSession) => (session ? { session } : {});

function applySession<T extends { session(s: ClientSession): T }>(query: T, session?: ClientSession): T {
  return session ? query.session(session) : query;
}

async function nextReceiptNo(session?: ClientSession) {
  const query = CounterModel.findOneAndUpdate({ key: "receipt" }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  if (session) query.session(session);
  const counter: any = await query;
  return `RCP-${String(counter.seq).padStart(6, "0")}`;
}

/** Enqueues the payment-received SMS; never lets SMS errors reach the payment flow. */
async function queuePaymentSms(payment: any, tenancy: any, invoiceLink?: string | null) {
  try {
    await queuePaymentReceivedSms({ payment, tenancy, invoiceLink: invoiceLink || undefined });
  } catch (error) {
    console.error("[payments] SMS notification failed (payment unaffected)", error);
  }
}

/**
 * Seeds the ledger for a tenancy that predates it: one INVOICE debit per
 * issued invoice and one PAYMENT credit per confirmed/reversed payment.
 * Idempotent via unique idempotency keys.
 */
export async function ensureLedgerBackfill(tenancyId: string, session?: ClientSession) {
  await connectDB();
  if (await hasLedgerEntries(tenancyId, session)) return false;

  const invoiceQuery = InvoiceModel.find({ tenancyId, status: { $in: ["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"] } });
  const paymentQuery = PaymentModel.find({ tenancyId, status: { $in: ["CONFIRMED", "REVERSED"] } });
  const [invoices, payments] = await Promise.all([
    applySession(invoiceQuery, session).sort({ createdAt: 1 }).lean(),
    applySession(paymentQuery, session).sort({ paidAt: 1 }).lean(),
  ]);

  const events = [
    ...invoices.map((invoice: any) => ({
      date: invoice.issuedAt || invoice.createdAt || invoice.dueDate,
      kind: "INVOICE" as const,
      doc: invoice,
    })),
    ...payments.map((payment: any) => ({
      date: payment.paidAt || payment.createdAt,
      kind: "PAYMENT" as const,
      doc: payment,
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || (a.kind === "INVOICE" ? -1 : 1) - (b.kind === "INVOICE" ? -1 : 1));

  for (const event of events) {
    if (event.kind === "INVOICE") {
      const invoice: any = event.doc;
      await postLedgerEntry(
        {
          ownerId: invoice.ownerId ? String(invoice.ownerId) : undefined,
          tenancyId,
          date: new Date(event.date),
          type: "INVOICE",
          debit: Number(invoice.total || 0),
          refType: "Invoice",
          refId: String(invoice._id),
          note: `Invoice ${invoice.period}`,
          idempotencyKey: `INVOICE:${String(invoice._id)}`,
        },
        session
      );
    } else {
      const payment: any = event.doc;
      const amount = Number(payment.amount || 0);
      await postLedgerEntry(
        {
          ownerId: payment.ownerId ? String(payment.ownerId) : undefined,
          tenancyId,
          date: new Date(event.date),
          type: "PAYMENT",
          debit: amount < 0 ? -amount : 0,
          credit: amount > 0 ? amount : 0,
          refType: "Payment",
          refId: String(payment._id),
          note: payment.receiptNo ? `Payment ${payment.receiptNo}` : "Payment",
          idempotencyKey: `PAYMENT:${String(payment._id)}`,
        },
        session
      );
    }
  }
  return true;
}

/**
 * Credit held for a tenancy = confirmed payment money not yet allocated to an
 * invoice, minus credit that has already been applied to invoices.
 */
export async function getCreditAvailable(tenancyId: string, session?: ClientSession): Promise<number> {
  await connectDB();
  const tenancyObjectId = new Types.ObjectId(tenancyId);
  const paymentQuery = PaymentModel.aggregate([
    { $match: { tenancyId: tenancyObjectId, status: { $in: ["CONFIRMED", "REVERSED"] } } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  const allocationQuery = PaymentAllocationModel.aggregate([
    { $match: { tenancyId: tenancyObjectId, reversedAt: { $exists: false } } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  if (session) {
    paymentQuery.session(session);
    allocationQuery.session(session);
  }
  const [payments, allocations] = await Promise.all([paymentQuery, allocationQuery]);
  return creditFromAllocations(Number(payments[0]?.total || 0), Number(allocations[0]?.total || 0));
}

/**
 * Applies held credit to an invoice. Credit application is informational in
 * the ledger (zero-net row) because the receivable was already reduced when
 * the overpayment was credited and the invoice was debited.
 */
export async function applyCreditToInvoice(
  invoice: any,
  input: { tenancyId: string; ownerId?: string; actorId?: string },
  session?: ClientSession
): Promise<number> {
  if (!invoice || invoice.balance <= 0) return 0;
  const credit = await getCreditAvailable(input.tenancyId, session);
  const applied = Math.min(credit, invoice.balance);
  if (applied <= 0) return 0;

  const allocation = (await PaymentAllocationModel.create(
    [
      {
        ownerId: input.ownerId,
        tenancyId: input.tenancyId,
        invoiceId: invoice._id,
        amount: applied,
        source: "CREDIT",
        createdBy: input.actorId,
      },
    ],
    sessionOptions(session)
  ))[0];

  invoice.paidAmount = (invoice.paidAmount || 0) + applied;
  invoice.balance = Math.max(0, invoice.balance - applied);
  invoice.status = invoiceStatusAfterPayment({
    total: invoice.total,
    paidAmount: invoice.paidAmount,
    balance: invoice.balance,
    dueDate: invoice.dueDate,
  });
  await invoice.save(sessionOptions(session));

  await postLedgerEntry(
    {
      ownerId: input.ownerId,
      tenancyId: input.tenancyId,
      type: "CREDIT_APPLIED",
      amount: applied,
      refType: "PaymentAllocation",
      refId: String(allocation._id),
      note: `Credit applied to invoice ${invoice.period}`,
      createdBy: input.actorId,
      idempotencyKey: `CREDIT_APPLIED:${String(allocation._id)}`,
    },
    session
  );
  return applied;
}

/** Allocates a confirmed payment across invoices (FIFO or an admin override). */
export async function allocatePayment(input: {
  paymentId?: string;
  tenancyId: string;
  ownerId?: string;
  amountMinor: number;
  override?: AllocationOverride[];
  preferredInvoiceId?: string;
  actorId?: string;
  session?: ClientSession;
}) {
  const invoiceQuery = InvoiceModel.find({
    tenancyId: input.tenancyId,
    status: { $in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] },
    balance: { $gt: 0 },
  });
  const invoices: any[] = await applySession(invoiceQuery, input.session).sort({ dueDate: 1, period: 1 }).lean();
  const plan = planAllocation({
    amount: input.amountMinor,
    invoices: invoices.map((invoice) => ({
      id: String(invoice._id),
      period: invoice.period,
      dueDate: invoice.dueDate,
      balance: invoice.balance,
    })),
    override: input.override,
    preferredInvoiceId: input.override?.length ? undefined : input.preferredInvoiceId,
  });

  for (const allocation of plan.allocations) {
    const invoice: any = await InvoiceModel.findOne({ _id: allocation.invoiceId, tenancyId: input.tenancyId }).session(input.session ?? null);
    if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
    const applied = Math.min(allocation.amount, invoice.balance);
    if (applied <= 0) continue;
    invoice.paidAmount = (invoice.paidAmount || 0) + applied;
    invoice.balance = Math.max(0, invoice.balance - applied);
    invoice.status = invoiceStatusAfterPayment({
      total: invoice.total,
      paidAmount: invoice.paidAmount,
      balance: invoice.balance,
      dueDate: invoice.dueDate,
    });
    await invoice.save(sessionOptions(input.session));

    await PaymentAllocationModel.create(
      [
        {
          ownerId: input.ownerId,
          tenancyId: input.tenancyId,
          paymentId: input.paymentId,
          invoiceId: invoice._id,
          amount: applied,
          source: "PAYMENT",
          createdBy: input.actorId,
        },
      ],
      sessionOptions(input.session)
    );
  }

  return { allocations: plan.allocations, credit: plan.credit, allocated: input.amountMinor - plan.credit };
}

async function buildReceiptSnapshot(payment: any, allocations: Array<{ invoiceId: string; amount: number }>, credit: number) {
  const invoices = await InvoiceModel.find({ _id: { $in: allocations.map((a) => a.invoiceId) } }).select("period invoiceNo").lean();
  const byId = new Map(invoices.map((invoice: any) => [String(invoice._id), invoice]));
  return {
    receiptNo: payment.receiptNo,
    issuedAt: new Date(),
    amount: payment.amount,
    method: payment.method,
    reference: payment.reference,
    paidAt: payment.paidAt,
    credit,
    allocations: allocations.map((allocation) => ({
      invoiceId: allocation.invoiceId,
      period: (byId.get(allocation.invoiceId) as any)?.period || "",
      invoiceNo: (byId.get(allocation.invoiceId) as any)?.invoiceNo || "",
      amount: allocation.amount,
    })),
  };
}

/**
 * Records a payment. Confirmed payments are allocated and ledgered in one
 * transaction; pending tenant claims only create the payment row.
 */
export async function recordPayment(input: {
  tenancyId: string;
  amountMinor: number;
  method: "ONLINE" | "CASH" | "BANK" | "MOBILE_WALLET";
  reference?: string;
  paidAt?: Date;
  invoiceId?: string;
  allocations?: AllocationOverride[];
  recordedBy?: string;
  source?: "ADMIN" | "TENANT_CLAIM" | "GATEWAY";
  note?: string;
  proofUrl?: string;
  idempotencyKey?: string;
  confirm?: boolean;
  gateway?: any;
  session?: ClientSession;
  viewer?: Viewer;
}) {
  await connectDB();
  if (!Number.isFinite(input.amountMinor) || input.amountMinor <= 0) {
    throw new AppError("Amount must be positive", 400, "BAD_AMOUNT");
  }

  const work = async (session?: ClientSession) => {
    const tenancyQuery = TenancyModel.findById(input.tenancyId);
    const tenancy: any = await applySession(tenancyQuery, session).lean();
    if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
    if (input.viewer) assertOwner(input.viewer, tenancy.ownerId);

    if (input.idempotencyKey) {
      const existingQuery = PaymentModel.findOne({ idempotencyKey: input.idempotencyKey });
      const existing: any = await applySession(existingQuery, session).lean();
      if (existing) return { payment: existing, tenancy, duplicate: true };
    }

    const normalizedReference = normalizeTransactionReference(input.reference);
    if (normalizedReference) {
      const candidatesQuery = PaymentModel.find({
        tenancyId: input.tenancyId,
        method: input.method,
        status: { $in: [...BLOCKING_TRANSACTION_STATUSES] },
        reference: { $exists: true, $nin: [null, ""] },
      }).select("method reference referenceNormalized status");
      const candidates = await applySession(candidatesQuery, session).lean();
      if (isDuplicateTransaction(candidates, input.method, normalizedReference)) {
        throw new AppError("A payment with this transaction ID already exists for this tenant", 409, "DUPLICATE_TRANSACTION");
      }
    }

    const status = input.confirm === false ? "PENDING_CONFIRMATION" : "CONFIRMED";
    const ownerId = tenancy.ownerId ? String(tenancy.ownerId) : undefined;
    const doc = {
      ownerId,
      tenancyId: input.tenancyId,
      apartmentId: tenancy.apartmentId,
      invoiceId: input.invoiceId || undefined,
      amount: input.amountMinor,
      method: input.method,
      reference: input.reference,
      ...(normalizedReference ? { referenceNormalized: normalizedReference } : {}),
      paidAt: input.paidAt || new Date(),
      status,
      recordedBy: input.recordedBy,
      source: input.source || "ADMIN",
      note: input.note,
      proofUrl: input.proofUrl,
      idempotencyKey: input.idempotencyKey,
      gateway: input.gateway,
      receiptNo: status === "CONFIRMED" ? await nextReceiptNo(session) : undefined,
    };
    const payment = (await PaymentModel.create([doc], sessionOptions(session)))[0] as any;

    if (status === "CONFIRMED") {
      await ensureLedgerBackfill(input.tenancyId, session);
      await postLedgerEntry(
        {
          ownerId,
          tenancyId: input.tenancyId,
          date: payment.paidAt,
          type: "PAYMENT",
          credit: input.amountMinor,
          refType: "Payment",
          refId: String(payment._id),
          note: payment.receiptNo ? `Payment ${payment.receiptNo}` : "Payment",
          createdBy: input.recordedBy,
          idempotencyKey: `PAYMENT:${String(payment._id)}`,
        },
        session
      );
      const override = input.allocations?.length ? input.allocations : undefined;
      const result = await allocatePayment({
        paymentId: String(payment._id),
        tenancyId: input.tenancyId,
        ownerId,
        amountMinor: input.amountMinor,
        override,
        preferredInvoiceId: input.invoiceId,
        actorId: input.recordedBy,
        session,
      });
      payment.creditAmount = result.credit;
      payment.receiptSnapshot = await buildReceiptSnapshot(payment, result.allocations, result.credit);
      await payment.save(sessionOptions(session));
      if (input.recordedBy) {
        await writeAudit(
          {
            ownerId,
            actorId: input.recordedBy,
            action: "payment.record",
            entityType: "Payment",
            entityId: String(payment._id),
            after: { amount: input.amountMinor, method: input.method, allocations: result.allocations, credit: result.credit },
          },
          session
        );
      }
    } else if (input.recordedBy) {
      await writeAudit(
        {
          ownerId,
          actorId: input.recordedBy,
          action: "payment.claim_submitted",
          entityType: "Payment",
          entityId: String(payment._id),
          after: { amount: input.amountMinor, method: input.method },
        },
        session
      );
    }

    return { payment, tenancy, duplicate: false };
  };

  let result: { payment: any; tenancy: any; duplicate: boolean };
  try {
    result = input.session ? await work(input.session) : await runInTransaction(work, { lockKey: input.tenancyId });
  } catch (error) {
    // Concurrent double-submit: the unique idempotency index rejected the second
    // insert. Return the payment that won instead of surfacing a duplicate error.
    if (input.idempotencyKey && (error as { code?: number })?.code === 11000) {
      const existing: any = await PaymentModel.findOne({ idempotencyKey: input.idempotencyKey }).lean();
      if (existing) return existing;
    }
    // Concurrent duplicate transaction reference: the unique partial index rejected the loser.
    if ((error as { code?: number; keyPattern?: Record<string, unknown> })?.code === 11000 && (error as { keyPattern?: Record<string, unknown> }).keyPattern?.referenceNormalized) {
      throw new AppError("A payment with this transaction ID already exists for this tenant", 409, "DUPLICATE_TRANSACTION");
    }
    throw error;
  }
  const payment: any = result.payment;
  const tenancy: any = result.tenancy;
  if (result.duplicate) return payment;

  if (payment.status === "CONFIRMED") {
    const allocation: any = await PaymentAllocationModel.findOne({ paymentId: payment._id, reversedAt: { $exists: false } }).lean();
    try {
      await notifyUsers({
        userIds: [String(tenancy.userId)],
        type: "PAYMENT_RECEIVED",
        titleKey: "notifications.events.PAYMENT_RECEIVED.title",
        bodyKey: "notifications.events.PAYMENT_RECEIVED.body",
        params: { amount: formatMoney(payment.amount), receiptNo: payment.receiptNo || "" },
        title: "Payment received",
        body: `We received ${(payment.amount / 100).toFixed(2)}. Receipt ${payment.receiptNo || ""}.`,
        link: allocation?.invoiceId ? `/portal/invoices/${String(allocation.invoiceId)}` : "/portal/payments",
        ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
        tenantScopeId: String(tenancy._id),
      });
    } catch (error) {
      console.error("[payments] in-app notification failed (payment unaffected)", error);
    }
    const link = await createInvoiceAccessLinkForPayment(String(payment._id), undefined, undefined).catch((error) => {
      console.error("[payments] invoice link generation failed (payment unaffected)", error);
      return null;
    });
    await queuePaymentSms(payment, tenancy, link?.url);
  } else {
    try {
      await notifyAdmins({
        ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
        type: "PAYMENT_CLAIM_SUBMITTED",
        titleKey: "notifications.events.PAYMENT_CLAIM_SUBMITTED.title",
        bodyKey: "notifications.events.PAYMENT_CLAIM_SUBMITTED.body",
        params: { amount: formatMoney(payment.amount) },
        title: "Payment claim submitted",
        body: `A tenant submitted a ${(payment.amount / 100).toFixed(2)} payment claim.`,
        link: `/admin/payments/${String(payment._id)}`,
      });
    } catch (error) {
      console.error("[payments] admin notification failed (claim unaffected)", error);
    }
  }
  return payment;
}

/** Marks overdue invoices and restores status when an overdue invoice is paid or rescheduled. */
export async function syncOverdueInvoices(scope: Record<string, unknown> = {}) {
  await connectDB();
  const today = startOfDay(new Date());
  const marked = await InvoiceModel.updateMany(
    { ...scope, balance: { $gt: 0 }, dueDate: { $lt: today }, status: "ISSUED" },
    { $set: { status: "OVERDUE" } }
  );
  // Partly-paid invoices stay PARTIALLY_PAID even past due (also repairs legacy rows).
  const restoredPartial = await InvoiceModel.updateMany(
    { ...scope, balance: { $gt: 0 }, paidAmount: { $gt: 0 }, status: "OVERDUE" },
    { $set: { status: "PARTIALLY_PAID" } }
  );
  const restored = await InvoiceModel.updateMany(
    { ...scope, status: "OVERDUE", balance: { $gt: 0 }, dueDate: { $gte: today } },
    [{ $set: { status: { $cond: [{ $gt: ["$paidAmount", 0] }, "PARTIALLY_PAID", "ISSUED"] } } }],
    { updatePipeline: true }
  );
  const settled = await InvoiceModel.updateMany(
    { ...scope, status: "OVERDUE", balance: { $lte: 0 } },
    { $set: { status: "PAID" } }
  );
  return { marked: marked.modifiedCount, restoredPartial: restoredPartial.modifiedCount, restored: restored.modifiedCount, settled: settled.modifiedCount };
}

export type StatementMonth = {
  period: string;
  invoiceId: string;
  invoiceNo?: string;
  billed: number;
  paid: number;
  balance: number;
  status: string;
  dueDate?: Date;
  paidOn?: Date;
  allocations: Array<{ receiptNo?: string; amount: number; paymentId?: string; source: string; paidAt?: Date }>;
};

export type TenancyStatement = {
  tenancyId: string;
  summary: {
    totalBilled: number;
    totalPaid: number;
    outstanding: number;
    credit: number;
    monthsOverdue: number;
    maxDaysOverdue: number;
    lastPaymentAt?: Date;
  };
  months: StatementMonth[];
  ledger: Array<Record<string, any>>;
  ledgerSummary: { debit: number; credit: number; closingBalance: number };
};

/** Summary + month-by-month table + full statement for one tenancy. */
export async function getTenancyStatement(
  tenancyId: string,
  viewer?: Viewer & { tenancyId?: string },
  ledgerFilter: { from?: Date; to?: Date; type?: any } = {}
): Promise<TenancyStatement> {
  await connectDB();
  const tenancy: any = await TenancyModel.findById(tenancyId).lean();
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  if (viewer && viewer.role !== "TENANT") assertOwner(viewer, tenancy.ownerId);
  if (viewer?.role === "TENANT" && String(tenancy._id) !== viewer.tenancyId) {
    throw new AppError("Forbidden", 403, "FORBIDDEN");
  }

  await ensureLedgerBackfill(tenancyId);
  const [invoices, allocations, ledger, credit] = await Promise.all([
    InvoiceModel.find({ tenancyId, status: { $ne: "VOID" } }).sort({ period: 1 }).lean(),
    PaymentAllocationModel.find({ tenancyId, reversedAt: { $exists: false } }).sort({ createdAt: 1 }).lean(),
    listLedgerEntries(tenancyId, { limit: 2000, ...ledgerFilter }),
    getCreditAvailable(tenancyId),
  ]);
  const paymentIds = allocations.map((allocation: any) => allocation.paymentId).filter(Boolean);
  const payments = await PaymentModel.find({ _id: { $in: paymentIds } }).select("receiptNo paidAt method").lean();
  const paymentById = new Map(payments.map((payment: any) => [String(payment._id), payment]));

  const months: StatementMonth[] = invoices.map((invoice: any) => {
    const rows = allocations.filter((allocation: any) => String(allocation.invoiceId) === String(invoice._id));
    const mapped = rows.map((allocation: any) => {
      const payment: any = allocation.paymentId ? paymentById.get(String(allocation.paymentId)) : null;
      return {
        receiptNo: payment?.receiptNo,
        amount: allocation.amount,
        paymentId: allocation.paymentId ? String(allocation.paymentId) : undefined,
        source: allocation.source,
        paidAt: payment?.paidAt || allocation.createdAt,
      };
    });
    const paidOn = mapped.reduce<Date | undefined>((latest, row) => {
      const date = row.paidAt ? new Date(row.paidAt) : undefined;
      return date && (!latest || date > latest) ? date : latest;
    }, undefined);
    return {
      period: invoice.period,
      invoiceId: String(invoice._id),
      invoiceNo: invoice.invoiceNo,
      billed: invoice.total,
      paid: invoice.paidAmount,
      balance: invoice.balance,
      status: invoice.status,
      dueDate: invoice.dueDate,
      paidOn,
      allocations: mapped,
    };
  });

  const totalBilled = invoices.reduce((sum: number, invoice: any) => sum + invoice.total, 0);
  const totalPaid = invoices.reduce((sum: number, invoice: any) => sum + invoice.paidAmount, 0);
  const outstanding = invoices.reduce((sum: number, invoice: any) => sum + invoice.balance, 0);
  const today = new Date();
  const overdue = invoices.filter((invoice: any) => invoice.balance > 0 && daysOverdue(invoice.dueDate, today) > 0);
  const lastPayment = payments.reduce<Date | undefined>((latest, payment: any) => {
    const date = payment.paidAt ? new Date(payment.paidAt) : undefined;
    return date && (!latest || date > latest) ? date : latest;
  }, undefined);

  return {
    tenancyId,
    summary: {
      totalBilled,
      totalPaid,
      outstanding,
      credit,
      monthsOverdue: overdue.length,
      maxDaysOverdue: overdue.reduce((max: number, invoice: any) => Math.max(max, daysOverdue(invoice.dueDate, today)), 0),
      lastPaymentAt: lastPayment,
    },
    months,
    ledger: ledger as Array<Record<string, any>>,
    ledgerSummary: summarizeLedger(ledger as any[]),
  };
}

/** Approves a pending tenant claim, optionally overriding the invoice allocation. */
export async function approveClaim(actorId: string, paymentId: string, viewer?: Viewer, override?: AllocationOverride[]) {
  await connectDB();
  const pre: any = await PaymentModel.findById(paymentId).select("tenancyId ownerId").lean();
  if (!pre) throw new AppError("Payment claim not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, pre.ownerId);
  const result = await runInTransaction(async (session) => {
    const payment: any = await PaymentModel.findById(paymentId).session(session ?? null);
    if (!payment) throw new AppError("Payment claim not found", 404, "NOT_FOUND");
    if (viewer) assertOwner(viewer, payment.ownerId);
    if (payment.status === "CONFIRMED") return { payment, alreadyApproved: true, tenancy: null as any, invoiceId: null as any };
    if (payment.status !== "PENDING_CONFIRMATION") throw new AppError("Claim cannot be approved", 409, "INVALID_STATUS");

    // No override + no unpaid issued invoice: issue the earliest draft, or
    // generate and issue the next unbilled month, so the money has a bill to
    // apply to. A variable-entry failure aborts the whole approval (still pending).
    if (!override?.length) {
      const openInvoice = await InvoiceModel.findOne({
        tenancyId: payment.tenancyId,
        status: { $in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] },
        balance: { $gt: 0 },
      })
        .session(session ?? null)
        .lean();
      if (!openInvoice) {
        const tenancyForIssue: any = await TenancyModel.findById(payment.tenancyId).session(session ?? null).lean();
        if (!tenancyForIssue) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
        let draft: any = await InvoiceModel.findOne({ tenancyId: payment.tenancyId, status: "DRAFT" })
          .sort({ period: 1 })
          .session(session ?? null)
          .lean();
        if (!draft) {
          const billedPeriods = new Set(
            (await InvoiceModel.find({ tenancyId: payment.tenancyId }).select("period").session(session ?? null).lean()).map((row: any) => row.period)
          );
          let period = monthKey(new Date(tenancyForIssue.startDate));
          while (billedPeriods.has(period)) {
            const [y, m] = period.split("-").map(Number);
            period = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
          }
          const variableCharges = chargesForPeriod(tenancyForIssue, period).filter((charge: any) => charge.type === "VARIABLE");
          if (variableCharges.length > 0) {
            throw new AppError(
              `Enter the variable amount for: ${variableCharges.map((charge: any) => charge.name).join(", ")} — generate the invoice from Billing and enter the amounts first`,
              400,
              "VARIABLE_NOT_ENTERED"
            );
          }
          draft = (await createDraftInvoice(tenancyForIssue, period, { actorId, session })).invoice;
        }
        await issueInvoiceInSession(actorId, String(draft._id), session);
      }
    }

    const before = { status: payment.status };
    payment.status = "CONFIRMED";
    payment.approvedBy = actorId as any;
    payment.receiptNo = await nextReceiptNo(session);
    await payment.save(sessionOptions(session));

    await ensureLedgerBackfill(String(payment.tenancyId), session);
    await postLedgerEntry(
      {
        ownerId: payment.ownerId ? String(payment.ownerId) : undefined,
        tenancyId: String(payment.tenancyId),
        date: payment.paidAt,
        type: "PAYMENT",
        credit: payment.amount,
        refType: "Payment",
        refId: String(payment._id),
        note: `Payment ${payment.receiptNo}`,
        createdBy: actorId,
        idempotencyKey: `PAYMENT:${String(payment._id)}`,
      },
      session
    );
    const allocation = await allocatePayment({
      paymentId: String(payment._id),
      tenancyId: String(payment.tenancyId),
      ownerId: payment.ownerId ? String(payment.ownerId) : undefined,
      amountMinor: payment.amount,
      override,
      actorId,
      session,
    });
    payment.creditAmount = allocation.credit;
    payment.receiptSnapshot = await buildReceiptSnapshot(payment, allocation.allocations, allocation.credit);
    await payment.save(sessionOptions(session));

    await writeAudit(
      {
        ownerId: payment.ownerId ? String(payment.ownerId) : undefined,
        actorId,
        action: "payment.approve_claim",
        entityType: "Payment",
        entityId: String(payment._id),
        before,
        after: { status: "CONFIRMED", allocations: allocation.allocations, credit: allocation.credit },
      },
      session
    );
    const tenancy: any = await TenancyModel.findById(payment.tenancyId).session(session ?? null).lean();
    return { payment, alreadyApproved: false, tenancy, invoiceId: allocation.allocations[0]?.invoiceId ?? null };
  }, { lockKey: String(pre.tenancyId) });

  if (!result.alreadyApproved && result.tenancy) {
    try {
      await notifyUsers({
        userIds: [String(result.tenancy.userId)],
        type: "PAYMENT_CLAIM_APPROVED",
        titleKey: "notifications.events.PAYMENT_CLAIM_APPROVED.title",
        bodyKey: "notifications.events.PAYMENT_CLAIM_APPROVED.body",
        params: { receiptNo: result.payment.receiptNo || "" },
        title: "Payment claim approved",
        body: `Your payment claim ${result.payment.receiptNo || ""} was approved.`,
        link: result.invoiceId ? `/portal/invoices/${String(result.invoiceId)}` : "/portal/payments",
        ownerId: result.tenancy.ownerId ? String(result.tenancy.ownerId) : undefined,
        tenantScopeId: String(result.tenancy._id),
      });
    } catch (error) {
      console.error("[payments] in-app notification failed (payment unaffected)", error);
    }
    const link = await createInvoiceAccessLinkForPayment(String(result.payment._id), undefined, undefined).catch(() => null);
    await queuePaymentSms(result.payment, result.tenancy, link?.url);
  }
  return result.payment;
}

/** Rejects a pending claim. The row is kept for audit; nothing is allocated. */
export async function rejectClaim(actorId: string, paymentId: string, reason: string | undefined, viewer?: Viewer) {
  if (!reason?.trim()) throw new AppError("A rejection reason is required", 400, "REASON_REQUIRED");
  await connectDB();
  const payment: any = await PaymentModel.findOneAndUpdate(
    { _id: paymentId, status: "PENDING_CONFIRMATION", ...(viewer ? (viewer.role === "SUPER_ADMIN" ? {} : { ownerId: viewer.sub }) : {}) },
    { status: "REJECTED", approvedBy: actorId, note: reason ? `Rejected: ${reason}` : "Rejected" },
    { new: true }
  ).lean();
  if (!payment) throw new AppError("Pending claim not found", 404, "NOT_FOUND");
  await writeAudit({ ownerId: payment.ownerId ? String(payment.ownerId) : undefined, actorId, action: "payment.reject_claim", entityType: "Payment", entityId: paymentId, after: { reason } });
  const tenancy: any = await TenancyModel.findById(payment.tenancyId).lean();
  if (tenancy) {
    await notifyUsers({
      userIds: [String(tenancy.userId)],
      type: "PAYMENT_CLAIM_REJECTED",
      titleKey: "notifications.events.PAYMENT_CLAIM_REJECTED.title",
      bodyKey: "notifications.events.PAYMENT_CLAIM_REJECTED.body",
      params: { amount: formatMoney(payment.amount), reason: reason || "" },
      title: "Payment claim rejected",
      body: `Your claim for ${(payment.amount / 100).toFixed(2)} was rejected.${reason ? ` Reason: ${reason}` : ""}`,
      link: "/portal/payments",
      ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
      tenantScopeId: String(tenancy._id),
    });
  }
  return payment;
}

/** Reverses a payment with REVERSAL ledger rows and restored invoices. Never deletes. */
export async function reversePayment(actorId: string, paymentId: string, reason: string, viewer?: Viewer) {
  await connectDB();
  const pre: any = await PaymentModel.findById(paymentId).select("tenancyId ownerId").lean();
  if (!pre) throw new AppError("Payment not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, pre.ownerId);
  const result = await runInTransaction(async (session) => {
    // Atomic claim: only one reversal can ever win, even without a transaction.
    const original: any = await PaymentModel.findOneAndUpdate(
      {
        _id: paymentId,
        status: "CONFIRMED",
        ...(viewer && viewer.role !== "SUPER_ADMIN" ? { ownerId: viewer.sub } : {}),
      },
      { $set: { status: "REVERSED", reversedAt: new Date(), reversedBy: actorId } },
      { returnDocument: "before", session: session ?? null }
    );
    if (!original) throw new AppError("Confirmed payment not found or already reversed", 404, "NOT_FOUND");
    if (viewer) assertOwner(viewer, original.ownerId);
    if (Number(original.amount) < 0) throw new AppError("A reversal cannot be reversed again", 409, "INVALID_STATUS");

    const allocations = await PaymentAllocationModel.find({ paymentId: original._id, reversedAt: { $exists: false } }).session(session ?? null);
    for (const allocation of allocations as any[]) {
      const invoice: any = await InvoiceModel.findById(allocation.invoiceId).session(session ?? null);
      if (invoice) {
        invoice.paidAmount = Math.max(0, invoice.paidAmount - allocation.amount);
        invoice.balance = Math.max(0, invoice.total - invoice.paidAmount);
        invoice.status = invoiceStatusAfterPayment({ total: invoice.total, paidAmount: invoice.paidAmount, balance: invoice.balance, dueDate: invoice.dueDate });
        await invoice.save(sessionOptions(session));
      }
      allocation.reversedAt = new Date();
      allocation.reversedBy = actorId;
      allocation.reversalReason = reason;
      allocation.isReversed = true;
      await allocation.save(sessionOptions(session));
    }

    const reversal = (await PaymentModel.create(
      [
        {
          ownerId: original.ownerId,
          tenancyId: original.tenancyId,
          apartmentId: original.apartmentId,
          invoiceId: original.invoiceId,
          amount: -original.amount,
          method: original.method,
          reference: `REVERSAL:${original.receiptNo}`,
          status: "REVERSED",
          recordedBy: actorId,
          note: reason,
          paidAt: new Date(),
        },
      ],
      sessionOptions(session)
    ))[0] as any;

    await postLedgerEntry(
      {
        ownerId: original.ownerId ? String(original.ownerId) : undefined,
        tenancyId: String(original.tenancyId),
        type: "REVERSAL",
        debit: original.amount,
        refType: "Payment",
        refId: String(original._id),
        note: `Reversal of ${original.receiptNo || "payment"}: ${reason}`,
        createdBy: actorId,
        idempotencyKey: `REVERSAL:${String(reversal._id)}`,
      },
      session
    );

    // If the reversal removed credit that had already been applied to invoices,
    // unwind those credit allocations (newest first) until no credit is owed.
    let credit = await getCreditAvailable(String(original.tenancyId), session);
    const appliedCredit = await PaymentAllocationModel.find({ tenancyId: original.tenancyId, source: "CREDIT", reversedAt: { $exists: false } })
      .sort({ createdAt: -1 })
      .session(session ?? null);
    let creditReversed = 0;
    for (const allocation of appliedCredit as any[]) {
      if (credit >= 0) break;
      const invoice: any = await InvoiceModel.findById(allocation.invoiceId).session(session ?? null);
      if (invoice) {
        invoice.paidAmount = Math.max(0, invoice.paidAmount - allocation.amount);
        invoice.balance = Math.max(0, invoice.total - invoice.paidAmount);
        invoice.status = invoiceStatusAfterPayment({ total: invoice.total, paidAmount: invoice.paidAmount, balance: invoice.balance, dueDate: invoice.dueDate });
        await invoice.save(sessionOptions(session));
      }
      allocation.reversedAt = new Date();
      allocation.reversedBy = actorId;
      allocation.reversalReason = `Payment reversal: ${reason}`;
      allocation.isReversed = true;
      await allocation.save(sessionOptions(session));
      creditReversed += allocation.amount;
      credit = await getCreditAvailable(String(original.tenancyId), session);
    }
    if (creditReversed > 0) {
      await postLedgerEntry(
        {
          ownerId: original.ownerId ? String(original.ownerId) : undefined,
          tenancyId: String(original.tenancyId),
          type: "REVERSAL",
          debit: creditReversed,
          refType: "CreditApplied",
          refId: String(original._id),
          note: `Credit unwound after reversal: ${reason}`,
          createdBy: actorId,
        },
        session
      );
    }

    await writeAudit(
      {
        ownerId: original.ownerId ? String(original.ownerId) : undefined,
        actorId,
        action: "payment.reverse",
        entityType: "Payment",
        entityId: String(original._id),
        after: { reversalId: String(reversal._id), reason, creditReversed },
      },
      session
    );
    return { reversal, tenancyId: String(original.tenancyId) };
  }, { lockKey: String(pre.tenancyId) });

  const tenancy: any = await TenancyModel.findById(result.tenancyId).lean();
  if (tenancy) {
    await notifyUsers({
      userIds: [String(tenancy.userId)],
      type: "PAYMENT_REVERSED",
      titleKey: "notifications.events.PAYMENT_REVERSED.title",
      bodyKey: "notifications.events.PAYMENT_REVERSED.body",
      params: { reason },
      title: "Payment corrected",
      body: `A payment was reversed. Reason: ${reason}`,
      link: "/portal/payments",
      ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
      tenantScopeId: String(tenancy._id),
    });
  }
  return result.reversal;
}

// ---------------------------------------------------------------------------
// Public invoice/receipt links
// ---------------------------------------------------------------------------

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function tokenEquals(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function invoiceLinkUrl(token: string) {
  return `${env.APP_URL.replace(/\/+$/, "")}/i/${token}`;
}

export async function createInvoiceAccessLink(input: {
  paymentId: string;
  tenancyId: string;
  ownerId?: string;
  invoiceId?: string;
  actorId?: string;
  expiresInDays?: number;
}) {
  await connectDB();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + (input.expiresInDays ?? env.INVOICE_LINK_EXPIRES_DAYS) * 86_400_000);
  const doc = await InvoiceAccessTokenModel.create({
    ownerId: input.ownerId,
    tokenHash: hashToken(token),
    paymentId: input.paymentId,
    invoiceId: input.invoiceId,
    tenancyId: input.tenancyId,
    expiresAt,
    createdBy: input.actorId,
  });
  return { id: String(doc._id), token, url: invoiceLinkUrl(token), expiresAt };
}

/** Creates a link for a payment if none is active. Used by the payment flow. */
export async function createInvoiceAccessLinkForPayment(paymentId: string, actorId?: string, viewer?: Viewer) {
  await connectDB();
  const payment: any = await PaymentModel.findById(paymentId).lean();
  if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, payment.ownerId);
  const existing = await InvoiceAccessTokenModel.findOne({ paymentId: payment._id, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } }).lean();
  if (existing) return { id: String(existing._id), token: null, url: null, expiresAt: existing.expiresAt, existing: true };
  const allocation: any = await PaymentAllocationModel.findOne({ paymentId: payment._id, reversedAt: { $exists: false } }).lean();
  return {
    ...(await createInvoiceAccessLink({
      paymentId: String(payment._id),
      tenancyId: String(payment.tenancyId),
      ownerId: payment.ownerId ? String(payment.ownerId) : undefined,
      invoiceId: allocation?.invoiceId ? String(allocation.invoiceId) : undefined,
      actorId,
    })),
    existing: false,
  };
}

export async function revokeInvoiceAccessLink(actorId: string, linkId: string, viewer?: Viewer) {
  await connectDB();
  const query: Record<string, unknown> = { _id: linkId, revokedAt: { $exists: false } };
  if (viewer && viewer.role !== "SUPER_ADMIN") query.ownerId = viewer.sub;
  const link = await InvoiceAccessTokenModel.findOneAndUpdate(query, { revokedAt: new Date() }, { new: true }).lean();
  if (!link) throw new AppError("Link not found or already revoked", 404, "NOT_FOUND");
  await writeAudit({ ownerId: link.ownerId ? String(link.ownerId) : undefined, actorId, action: "invoice_link.revoke", entityType: "InvoiceAccessToken", entityId: linkId });
  return link;
}

export async function regenerateInvoiceAccessLink(actorId: string, paymentId: string, viewer?: Viewer) {
  await connectDB();
  const payment: any = await PaymentModel.findById(paymentId).lean();
  if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, payment.ownerId);
  await InvoiceAccessTokenModel.updateMany({ paymentId: payment._id, revokedAt: { $exists: false } }, { revokedAt: new Date() });
  const link = await createInvoiceAccessLinkForPayment(paymentId, actorId, viewer);
  await writeAudit({ ownerId: payment.ownerId ? String(payment.ownerId) : undefined, actorId, action: "invoice_link.regenerate", entityType: "Payment", entityId: paymentId });
  return link;
}

export async function listInvoiceAccessLinks(paymentId: string) {
  await connectDB();
  return InvoiceAccessTokenModel.find({ paymentId }).sort({ createdAt: -1 }).lean();
}

/**
 * Resolves a public token. Returns null for invalid, expired or revoked tokens
 * (callers render the same generic 404). Token comparison is constant-time.
 */
export async function resolveInvoiceAccessLink(token: string) {
  await connectDB();
  if (!token || token.length < 32) return null;
  const hash = hashToken(token);
  const link: any = await InvoiceAccessTokenModel.findOne({ tokenHash: hash }).lean();
  if (!link || !tokenEquals(hash, String(link.tokenHash))) return null;
  if (link.revokedAt || new Date(link.expiresAt) <= new Date()) return null;
  await InvoiceAccessTokenModel.updateOne({ _id: link._id }, { $inc: { viewCount: 1 }, $set: { lastViewedAt: new Date() } });
  return link;
}

/** Everything the public receipt page/PDF may show. No portal navigation, no other invoices. */
export async function getPublicInvoiceDocument(link: any) {
  await connectDB();
  const payment: any = await PaymentModel.findOne({ _id: link.paymentId }).lean();
  if (!payment) return null;
  const tenancy: any = await TenancyModel.findById(link.tenancyId).lean();
  const invoice: any = link.invoiceId ? await InvoiceModel.findById(link.invoiceId).lean() : null;
  const allocations = await PaymentAllocationModel.find({ paymentId: payment._id, reversedAt: { $exists: false } }).lean();
  const [profile, apartment, user] = await Promise.all([
    tenancy ? TenantProfileModel.findById(tenancy.tenantProfileId).select("fullName phone").lean() : null,
    tenancy ? ApartmentModel.findById(tenancy.apartmentId).select("unitCode").lean() : null,
    tenancy ? UserModel.findById(tenancy.userId).select("locale").lean() : null,
  ]);
  const phone = String((profile as any)?.phone || "");
  return {
    payment,
    tenancy,
    invoice,
    allocations,
    expiresAt: link.expiresAt,
    tenantName: (profile as any)?.fullName || "Tenant",
    unit: (apartment as any)?.unitCode || "—",
    tenantLocale: (user as any)?.locale || "en",
    phoneLast4: phone.slice(-4),
  };
}

export async function getPaymentDetail(paymentId: string, viewer?: Viewer) {
  await connectDB();
  const payment: any = await PaymentModel.findById(paymentId).lean();
  if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, payment.ownerId);
  const tenancy: any = await TenancyModel.findById(payment.tenancyId).lean();
  const allocations = await PaymentAllocationModel.find({ paymentId: payment._id, reversedAt: { $exists: false } }).lean();
  const invoiceIds = allocations.map((allocation: any) => allocation.invoiceId);
  const invoices = await InvoiceModel.find({ _id: { $in: invoiceIds } }).lean();
  const invoiceById = new Map(invoices.map((invoice: any) => [String(invoice._id), invoice]));
  const openInvoices = await InvoiceModel.find({ tenancyId: payment.tenancyId, balance: { $gt: 0 }, status: { $in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } })
    .sort({ dueDate: 1, period: 1 })
    .lean();
  const links = await listInvoiceAccessLinks(paymentId);
  return { payment, tenancy, allocations, invoices, invoiceById, openInvoices, links };
}

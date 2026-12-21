import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, type Viewer } from "@/lib/access";
import { withTransaction } from "@/lib/transaction";
import { PaymentModel, InvoiceModel } from "@/modules/billing/model";
import { TenancyModel } from "@/modules/tenancies/model";
import { writeAudit } from "@/modules/audit/service";
import { notifyUsers, notifyAdmins } from "@/modules/notifications/service";
import { queuePaymentReceivedSms } from "@/modules/sms/service";
import { CounterModel } from "./model";

/** Enqueues the payment-received SMS; never lets SMS errors reach the payment flow. */
async function queuePaymentSms(payment: any, tenancy: any) {
  try {
    await queuePaymentReceivedSms({ payment, tenancy });
  } catch (error) {
    console.error("[payments] SMS notification failed (payment unaffected)", error);
  }
}

async function nextReceiptNo(session?: ClientSession) {
  const counter = await CounterModel.findOneAndUpdate(
    { key: "receipt" },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return `RCP-${String(counter.seq).padStart(6, "0")}`;
}

/** Applies a confirmed payment to invoices oldest-first and records an append-only payment row. */
export async function recordPayment(input: {
  tenancyId: string;
  amountMinor: number;
  method: "ONLINE" | "CASH" | "BANK" | "MOBILE_WALLET";
  reference?: string;
  paidAt?: Date;
  invoiceId?: string;
  recordedBy?: string;
  source?: "ADMIN" | "TENANT_CLAIM" | "GATEWAY";
  note?: string;
  confirm?: boolean;
  gateway?: any;
  session?: ClientSession;
  viewer?: Viewer;
}) {
  await connectDB();
  const session = input.session;
  const tenancyQuery = TenancyModel.findById(input.tenancyId);
  if (session) tenancyQuery.session(session);
  const tenancy = await tenancyQuery.lean();
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  if (input.viewer) assertOwner(input.viewer, (tenancy as any).ownerId);
  if (input.amountMinor <= 0) throw new AppError("Amount must be positive", 400, "BAD_AMOUNT");

  const status = input.confirm === false ? "PENDING_CONFIRMATION" : "CONFIRMED";
  const ownerId = (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined;
  const doc = {
    ownerId,
    tenancyId: input.tenancyId,
    apartmentId: tenancy.apartmentId,
    invoiceId: input.invoiceId || undefined,
    amount: input.amountMinor,
    method: input.method,
    reference: input.reference,
    paidAt: input.paidAt || new Date(),
    status,
    recordedBy: input.recordedBy,
    source: input.source || "ADMIN",
    note: input.note,
    gateway: input.gateway,
    receiptNo: status === "CONFIRMED" ? await nextReceiptNo(session) : undefined,
  };
  const payment = session
    ? (await PaymentModel.create([doc], { session }))[0]
    : await PaymentModel.create(doc);

  if (status === "CONFIRMED") {
    const allocation = await allocatePayment(String(payment._id), input.tenancyId, input.amountMinor, input.invoiceId, session);
    payment.creditAmount = allocation.credit;
    if (session) await payment.save({ session }); else await payment.save();
    if (input.recordedBy) {
      await writeAudit({ ownerId, actorId: input.recordedBy, action: "payment.record", entityType: "Payment", entityId: String(payment._id), after: { amount: input.amountMinor, method: input.method } }, session);
    }
    if (!session) {
      try {
        await notifyPaymentConfirmed(payment, tenancy);
      } catch (error) {
        console.error("[payments] in-app notification failed (payment unaffected)", error);
      }
      // Runs after the write above commits; the unique (relatedType, relatedId)
      // index makes a second call for the same payment a no-op.
      await queuePaymentSms(payment, tenancy);
    }
  } else {
    if (!session) {
      await notifyAdmins({
        ownerId,
        type: "PAYMENT_CLAIM_SUBMITTED",
        title: "Payment claim submitted",
        body: `A tenant submitted a ${(input.amountMinor / 100).toFixed(2)} payment claim.`,
        link: "/admin/payments",
      });
    }
  }
  return payment;
}

/** Allocates payment to oldest unpaid invoices first; overpayments remain credit. */
export async function allocatePayment(paymentId: string, tenancyId: string, amountMinor: number, preferredInvoiceId?: string, session?: ClientSession) {
  let remaining = amountMinor;
  const query: Record<string, unknown> = { tenancyId, status: { $in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] }, balance: { $gt: 0 } };
  let invoiceQuery = InvoiceModel.find(query);
  if (session) invoiceQuery = invoiceQuery.session(session);
  const invoices = await invoiceQuery.sort({ dueDate: 1, createdAt: 1 });
  if (preferredInvoiceId) {
    const idx = invoices.findIndex((i: any) => String(i._id) === preferredInvoiceId);
    if (idx > 0) invoices.unshift(invoices.splice(idx, 1)[0]);
  }
  for (const inv of invoices as any[]) {
    if (remaining <= 0) break;
    const applied = Math.min(remaining, inv.balance);
    inv.paidAmount += applied;
    inv.balance -= applied;
    inv.status = inv.balance === 0 ? "PAID" : "PARTIALLY_PAID";
    if (session) await inv.save({ session }); else await inv.save();
    remaining -= applied;
  }
  if (session) {
    await PaymentModel.findByIdAndUpdate(paymentId, { creditAmount: remaining }, { session });
  } else {
    await PaymentModel.findByIdAndUpdate(paymentId, { creditAmount: remaining });
  }
  return { allocated: amountMinor - remaining, credit: remaining };
}

async function notifyPaymentConfirmed(payment: any, tenancy: any) {
  await notifyUsers({
    userIds: [String(tenancy.userId)],
    type: "PAYMENT_RECEIVED",
    title: "Payment received",
    body: `We received ${(payment.amount / 100).toFixed(2)}. Receipt ${payment.receiptNo || ""}.`,
    link: "/portal/payments",
  });
}

/** Approves a tenant payment claim transactionally and allocates it. */
export async function approveClaim(actorId: string, paymentId: string, viewer?: Viewer) {
  await connectDB();
  const result = await withTransaction(async (session: ClientSession) => {
    const payment = await PaymentModel.findById(paymentId).session(session);
    if (!payment) throw new AppError("Payment claim not found", 404, "NOT_FOUND");
    if (viewer) assertOwner(viewer, (payment as any).ownerId);
    if (payment.status === "CONFIRMED") return { payment, alreadyApproved: true, tenancy: null as any };
    if (payment.status !== "PENDING_CONFIRMATION") throw new AppError("Claim cannot be approved", 409, "INVALID_STATUS");
    const before = { status: payment.status };
    payment.status = "CONFIRMED";
    payment.approvedBy = actorId as any;
    payment.receiptNo = await nextReceiptNo(session);
    await payment.save({ session });
    await allocatePayment(String(payment._id), String(payment.tenancyId), payment.amount, payment.invoiceId ? String(payment.invoiceId) : undefined, session);
    await writeAudit({ ownerId: (payment as any).ownerId ? String((payment as any).ownerId) : undefined, actorId, action: "payment.approve_claim", entityType: "Payment", entityId: String(payment._id), before, after: { status: "CONFIRMED" } }, session);
    const tenancy = await TenancyModel.findById(payment.tenancyId).session(session).lean();
    return { payment, alreadyApproved: false, tenancy };
  });

  if (!result.alreadyApproved && result.tenancy) {
    try {
      await notifyPaymentConfirmed(result.payment, result.tenancy);
    } catch (error) {
      console.error("[payments] in-app notification failed (payment unaffected)", error);
    }
    await queuePaymentSms(result.payment, result.tenancy);
  }
  await notifyUsers({
    userIds: [String(result.tenancy?.userId || "")].filter(Boolean),
    type: "PAYMENT_CLAIM_APPROVED",
    title: "Payment claim approved",
    body: `Your payment claim ${result.payment.receiptNo || ""} was approved.`,
    link: "/portal/payments",
  });
  return result.payment;
}

/** Reverses a payment by appending a REVERSED row; corrections never hard-delete. */
export async function reversePayment(actorId: string, paymentId: string, reason: string, viewer?: Viewer) {
  await connectDB();
  const result = await withTransaction(async (session: ClientSession) => {
    const original = await PaymentModel.findById(paymentId).session(session);
    if (!original || original.status !== "CONFIRMED") throw new AppError("Confirmed payment not found", 404, "NOT_FOUND");
    if (viewer) assertOwner(viewer, (original as any).ownerId);
    const reversal = (await PaymentModel.create([{
      ownerId: (original as any).ownerId,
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
    }], { session }))[0];
    if (original.invoiceId) {
      const inv = await InvoiceModel.findById(original.invoiceId).session(session);
      if (inv) {
        inv.paidAmount = Math.max(0, inv.paidAmount - original.amount);
        inv.balance = inv.total - inv.paidAmount;
        inv.status = inv.balance <= 0 ? "PAID" : inv.paidAmount > 0 ? "PARTIALLY_PAID" : "ISSUED";
        await inv.save({ session });
      }
    }
    await writeAudit({ ownerId: (original as any).ownerId ? String((original as any).ownerId) : undefined, actorId, action: "payment.reverse", entityType: "Payment", entityId: String(original._id), after: { reversalId: String(reversal._id), reason } }, session);
    return { reversal, tenancyId: String(original.tenancyId) };
  });
  const tenancy = await TenancyModel.findById(result.tenancyId).lean();
  if (tenancy) {
    await notifyUsers({
      userIds: [String(tenancy.userId)],
      type: "PAYMENT_REVERSED",
      title: "Payment corrected",
      body: `A payment was reversed. Reason: ${reason}`,
      link: "/portal/payments",
    });
  }
  return result.reversal;
}

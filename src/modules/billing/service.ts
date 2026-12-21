import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, type Viewer } from "@/lib/access";
import { toMinor } from "@/lib/money";
import { monthKey } from "@/lib/utils";
import { TenancyModel } from "@/modules/tenancies/model";
import { InvoiceModel } from "./model";
import { writeAudit } from "@/modules/audit/service";
import { notifyUsers } from "@/modules/notifications/service";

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
  for (const c of tenancy.chargeTemplate || []) {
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

  const invoice = await InvoiceModel.create({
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
  if (input.actorId) {
    await writeAudit({ ownerId: (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined, actorId: input.actorId, action: "invoice.generate", entityType: "Invoice", entityId: String(invoice._id), after: { period, total: subtotal } });
  }
  return { invoice, created: true };
}

/** Issues a draft invoice, locking its line items and notifying the tenant. */
export async function issueInvoice(actorId: string, invoiceId: string, viewer?: Viewer) {
  await connectDB();
  const invoice = await InvoiceModel.findById(invoiceId);
  if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, (invoice as any).ownerId);
  if (invoice.status !== "DRAFT") throw new AppError("Only draft invoices can be issued", 409, "INVALID_STATUS");
  const before = { status: invoice.status };
  invoice.status = "ISSUED";
  invoice.issuedAt = new Date();
  await invoice.save();
  await writeAudit({ ownerId: (invoice as any).ownerId ? String((invoice as any).ownerId) : undefined, actorId, action: "invoice.issue", entityType: "Invoice", entityId: String(invoice._id), before, after: { status: "ISSUED" } });

  const tenancy = await TenancyModel.findById(invoice.tenancyId).lean();
  if (tenancy) {
    await notifyUsers({
      userIds: [String(tenancy.userId)],
      type: "INVOICE_ISSUED",
      title: `Invoice for ${invoice.period}`,
      body: `Your invoice of ${(invoice.total / 100).toFixed(2)} is ready.`,
      link: "/portal/invoices",
    });
  }
  return invoice;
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

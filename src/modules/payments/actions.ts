"use server";

import { revalidatePath } from "next/cache";
import { actionError, AppError, ok } from "@/lib/errors";
import { saveUpload } from "@/lib/uploads";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin, requireTenant } from "@/lib/rbac";
import { toMinor } from "@/lib/money";
import { manualPaymentSchema, claimPaymentSchema } from "./schema";
import {
  approveClaim,
  recordPayment,
  regenerateInvoiceAccessLink,
  rejectClaim,
  reversePayment,
  revokeInvoiceAccessLink,
} from "./service";

function revalidatePaymentSurfaces(paymentId?: string) {
  revalidatePath("/admin/payments");
  revalidatePath("/admin/billing");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/dashboard");
  revalidatePath("/portal/payments");
  revalidatePath("/portal/invoices");
  if (paymentId) revalidatePath(`/admin/payments/${paymentId}`);
}

export async function recordManualPaymentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = manualPaymentSchema.parse({
      tenancyId: formData.get("tenancyId"),
      amount: formData.get("amount"),
      method: formData.get("method"),
      reference: formData.get("reference") || "",
      paidAt: formData.get("paidAt") || "",
      invoiceId: formData.get("invoiceId") || "",
      note: formData.get("note") || "",
      idempotencyKey: formData.get("idempotencyKey") || "",
    });
    const payment = await recordPayment({
      tenancyId: data.tenancyId,
      amountMinor: toMinor(data.amount),
      method: data.method,
      reference: data.reference || undefined,
      paidAt: data.paidAt ? new Date(data.paidAt) : undefined,
      invoiceId: data.invoiceId || undefined,
      idempotencyKey: data.idempotencyKey || undefined,
      recordedBy: session.sub,
      source: "ADMIN",
      note: data.note || undefined,
      viewer: session,
    });
    revalidatePaymentSurfaces(String(payment._id));
    return ok({ id: String(payment._id), receiptNo: payment.receiptNo }, "Payment recorded and allocated");
  } catch (err) {
    return actionError(err);
  }
}

export async function submitPaymentClaimAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireTenant(session);
    const proofFile = formData.get("proof");
    let proofUrl = "";
    if (proofFile instanceof File && proofFile.size > 0) {
      const saved = await saveUpload(proofFile, "claims", {
        allowed: ["image/png", "image/jpeg", "image/webp", "application/pdf"],
        maxBytes: 5 * 1024 * 1024,
      });
      proofUrl = saved.url;
    }
    const data = claimPaymentSchema.parse({
      amount: formData.get("amount"),
      method: formData.get("method"),
      transactionId: formData.get("transactionId") || "",
      paidAt: formData.get("paidAt") || "",
      note: formData.get("note") || "",
      proofUrl,
    });
    const payment = await recordPayment({
      tenancyId: session.tenancyId!,
      amountMinor: toMinor(data.amount),
      method: data.method,
      reference: data.transactionId || undefined,
      paidAt: data.paidAt ? new Date(data.paidAt) : undefined,
      proofUrl: data.proofUrl || undefined,
      note: data.note,
      source: "TENANT_CLAIM",
      confirm: false,
    });
    revalidatePath("/portal/payments");
    return ok({ id: String(payment._id) }, "Payment claim submitted for admin confirmation");
  } catch (err) {
    return actionError(err);
  }
}

/** Approves a claim. Optional invoice/amount rows override FIFO. */
export async function approveClaimAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const paymentId = String(formData.get("paymentId"));
    const invoiceIds = formData.getAll("invoiceId").map(String);
    const amounts = formData.getAll("allocation").map((value) => Number(value || 0));
    const override = invoiceIds
      .map((invoiceId, index) => ({ invoiceId, amount: toMinor(amounts[index] || 0) }))
      .filter((allocation) => allocation.invoiceId && allocation.amount > 0);
    await approveClaim(session.sub, paymentId, session, override.length ? override : undefined);
    revalidatePaymentSurfaces(paymentId);
    return ok(undefined, "Claim approved and allocated");
  } catch (err) {
    return actionError(err);
  }
}

export async function rejectClaimAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const paymentId = String(formData.get("paymentId"));
    const reason = String(formData.get("reason") || "").trim();
    if (!reason) throw new AppError("A rejection reason is required", 400, "REASON_REQUIRED");
    await rejectClaim(session.sub, paymentId, reason, session);
    revalidatePaymentSurfaces(paymentId);
    return ok(undefined, "Claim rejected");
  } catch (err) {
    return actionError(err);
  }
}

export async function reversePaymentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const paymentId = String(formData.get("paymentId"));
    await reversePayment(session.sub, paymentId, String(formData.get("reason") || "Correction"), session);
    revalidatePaymentSurfaces(paymentId);
    return ok(undefined, "Payment reversed");
  } catch (err) {
    return actionError(err);
  }
}

/** Form-action variant kept for compact tables. */
export async function reversePaymentFormAction(formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    await reversePayment(session.sub, String(formData.get("paymentId")), String(formData.get("reason") || "Correction"), session);
    revalidatePaymentSurfaces(String(formData.get("paymentId")));
  } catch (err) {
    console.error(err);
  }
}

export async function regenerateInvoiceLinkAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const paymentId = String(formData.get("paymentId"));
    const link = await regenerateInvoiceAccessLink(session.sub, paymentId, session);
    revalidatePaymentSurfaces(paymentId);
    return ok({ url: link.url }, "New invoice link generated. Copy it now — it is shown only once.");
  } catch (err) {
    return actionError(err);
  }
}

export async function revokeInvoiceLinkAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const paymentId = String(formData.get("paymentId"));
    await revokeInvoiceAccessLink(session.sub, String(formData.get("linkId")), session);
    revalidatePaymentSurfaces(paymentId);
    return ok(undefined, "Invoice link revoked");
  } catch (err) {
    return actionError(err);
  }
}

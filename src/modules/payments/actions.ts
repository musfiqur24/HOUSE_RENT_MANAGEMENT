"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin, requireTenant } from "@/lib/rbac";
import { toMinor } from "@/lib/money";
import { manualPaymentSchema, claimPaymentSchema } from "./schema";
import { recordPayment, approveClaim, reversePayment } from "./service";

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
    });
    const payment = await recordPayment({
      tenancyId: data.tenancyId,
      amountMinor: toMinor(data.amount),
      method: data.method,
      reference: data.reference || undefined,
      paidAt: data.paidAt ? new Date(data.paidAt) : undefined,
      invoiceId: data.invoiceId || undefined,
      recordedBy: session.sub,
      source: "ADMIN",
      note: data.note || undefined,
      viewer: session,
    });
    revalidatePath("/admin/payments");
    revalidatePath("/admin/billing");
    return ok({ id: String(payment._id), receiptNo: payment.receiptNo }, "Payment recorded and allocated");
  } catch (err) {
    return actionError(err);
  }
}

export async function submitPaymentClaimAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireTenant(session);
    const data = claimPaymentSchema.parse({
      amount: formData.get("amount"),
      method: formData.get("method"),
      transactionId: formData.get("transactionId"),
      note: formData.get("note") || "",
    });
    const payment = await recordPayment({
      tenancyId: session.tenancyId!,
      amountMinor: toMinor(data.amount),
      method: data.method,
      reference: data.transactionId,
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

export async function approveClaimAction(formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    await approveClaim(session.sub, String(formData.get("paymentId")), session);
    revalidatePath("/admin/payments");
  } catch (err) {
    console.error(err);
  }
}

export async function rejectClaimAction(formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const { connectDB } = await import("@/lib/db");
    const { PaymentModel } = await import("@/modules/billing/model");
    const { ownerFilter } = await import("@/lib/access");
    await connectDB();
    const payment = await PaymentModel.findOneAndUpdate({ _id: String(formData.get("paymentId")), ...ownerFilter(session) }, { status: "REJECTED", approvedBy: session.sub }, { new: true }).lean();
    if (payment) {
      const { TenancyModel } = await import("@/modules/tenancies/model");
      const { notifyUsers } = await import("@/modules/notifications/service");
      const tenancy = await TenancyModel.findById(payment.tenancyId).lean();
      if (tenancy) await notifyUsers({ userIds: [String(tenancy.userId)], type: "PAYMENT_CLAIM_REJECTED", title: "Payment claim rejected", body: `Your claim for ${(payment.amount / 100).toFixed(2)} was rejected. Please contact your admin.`, link: "/portal/payments" });
    }
    revalidatePath("/admin/payments");
  } catch (err) {
    console.error(err);
  }
}

export async function reversePaymentFormAction(formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    await reversePayment(session.sub, String(formData.get("paymentId")), String(formData.get("reason") || "Correction"), session);
    revalidatePath("/admin/payments");
  } catch (err) {
    console.error(err);
  }
}

export async function reversePaymentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    await reversePayment(session.sub, String(formData.get("paymentId")), String(formData.get("reason") || "Correction"), session);
    revalidatePath("/admin/payments");
    return ok(undefined, "Payment reversed");
  } catch (err) {
    return actionError(err);
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { generateInvoice, issueInvoice, setVariableAmount, applyAdjustment, voidInvoice } from "./service";

export async function generateInvoiceAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const parsed = z.object({
      tenancyId: z.string().min(1),
      period: z.string().regex(/^\d{4}-\d{2}$/).optional().or(z.literal("")),
    }).parse({ tenancyId: formData.get("tenancyId"), period: formData.get("period") || "" });
    const result = await generateInvoice({ tenancyId: parsed.tenancyId, period: parsed.period || undefined, actorId: session.sub, viewer: session });
    revalidatePath("/admin/billing");
    return ok({ id: String((result.invoice as any)._id) }, result.created ? "Draft invoice created" : "Invoice already exists for this month");
  } catch (err) {
    return actionError(err);
  }
}

export async function issueInvoiceAction(formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    await issueInvoice(session.sub, String(formData.get("invoiceId")), session);
    revalidatePath("/admin/billing");
  } catch (err) {
    console.error(err);
  }
}

export async function setVariableAmountAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const invoiceId = String(formData.get("invoiceId"));
    const name = String(formData.get("name"));
    const amount = Number(String(formData.get("amount") || 0));
    await setVariableAmount(session.sub, invoiceId, name, Math.round(amount * 100), session);
    revalidatePath("/admin/billing");
    revalidatePath(`/admin/billing/${invoiceId}`);
    return ok(undefined, "Utility amount updated");
  } catch (err) {
    return actionError(err);
  }
}

export async function applyAdjustmentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const invoiceId = String(formData.get("invoiceId"));
    const amount = Number(String(formData.get("amount") || 0));
    const note = String(formData.get("note") || "");
    await applyAdjustment(session.sub, invoiceId, Math.round(amount * 100), note, session);
    revalidatePath("/admin/billing");
    revalidatePath(`/admin/billing/${invoiceId}`);
    return ok(undefined, "Adjustment applied");
  } catch (err) {
    return actionError(err);
  }
}

export async function voidInvoiceAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    await voidInvoice(session.sub, String(formData.get("invoiceId")), session);
    revalidatePath("/admin/billing");
    return ok(undefined, "Invoice voided");
  } catch (err) {
    return actionError(err);
  }
}
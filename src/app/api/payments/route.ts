import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin, requireTenant } from "@/lib/rbac";
import { z } from "zod";
import { manualPaymentSchema, claimPaymentSchema } from "@/modules/payments/schema";
import { recordPayment } from "@/modules/payments/service";
import { toMinor } from "@/lib/money";
import { assertSameOrigin } from "@/lib/csrf";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  if (!rateLimit(clientKey(request, "payments-api"), 10, 60 * 1000).allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  try {
    assertSameOrigin(request);
  } catch {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const session = await getCurrentUser();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  try {
    if (session.role === "TENANT") {
      requireTenant(session);
      const data = claimPaymentSchema.parse(body);
      const payment = await recordPayment({
        tenancyId: session.tenancyId,
        amountMinor: toMinor(data.amount),
        method: data.method,
        reference: data.transactionId,
        paidAt: data.paidAt ? new Date(data.paidAt) : undefined,
        proofUrl: data.proofUrl || undefined,
        note: data.note,
        source: "TENANT_CLAIM",
        confirm: false,
      });
      return NextResponse.json({ ok: true, id: String(payment._id) }, { status: 201 });
    }

    requireAdmin(session);
    const data = manualPaymentSchema.parse(body);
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
      viewer: session,
    });
    return NextResponse.json({ ok: true, id: String(payment._id), receiptNo: payment.receiptNo }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "Validation failed", issues: err.flatten() }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "Request failed" }, { status: 400 });
  }
}

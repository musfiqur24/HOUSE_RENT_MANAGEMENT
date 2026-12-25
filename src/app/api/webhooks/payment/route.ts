export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";
import { recordPayment } from "@/modules/payments/service";
import { isMockGatewayDisabledInProduction } from "@/integrations/payment";

function safeEqualHex(a: string, b: string) {
  try {
    const left = Buffer.from(a, "hex");
    const right = Buffer.from(b, "hex");
    return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
  } catch {
    return false;
  }
}

/**
 * Webhook verifies the HMAC signature, then records the payment with the
 * gateway order id attached. A unique partial index on gateway.orderId makes
 * duplicate/concurrent deliveries idempotent at the database level.
 */
export async function POST(request: NextRequest) {
  if (isMockGatewayDisabledInProduction()) {
    return NextResponse.json({ error: "Online payments are not available" }, { status: 503 });
  }
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || (process.env.NODE_ENV === "production" && secret === "dev-webhook-secret")) {
    return NextResponse.json({ error: "Payment webhook secret is not configured" }, { status: 503 });
  }

  const raw = await request.text();
  const signature = request.headers.get("x-webhook-signature") || "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  if (!safeEqualHex(signature, expected)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try { body = JSON.parse(raw) as Record<string, unknown>; } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const gatewayOrderId = String(body.orderId || body.transactionId || "");
  const amountMinor = Math.round(Number(body.amount || 0) * 100);
  const tenancyId = String(body.tenancyId || "");
  if (!gatewayOrderId || !Number.isFinite(amountMinor) || amountMinor <= 0 || !tenancyId) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  await connectDB();
  const duplicate = await PaymentModel.findOne({ "gateway.orderId": gatewayOrderId }).lean();
  if (duplicate) return NextResponse.json({ ok: true, duplicate: true });

  try {
    const payment = await recordPayment({
      tenancyId,
      amountMinor,
      method: "ONLINE",
      reference: gatewayOrderId,
      source: "GATEWAY",
      note: "Online payment via gateway webhook",
      gateway: { orderId: gatewayOrderId, verified: true, raw: body },
    });
    return NextResponse.json({ ok: true, id: String(payment._id) }, { status: 201 });
  } catch (error) {
    // Concurrent duplicate webhook: the unique index rejected the second row.
    if ((error as { code?: number })?.code === 11000) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    if ((error as { code?: string })?.code === "DUPLICATE_TRANSACTION") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    console.error("[payment-webhook] failed to record payment", error);
    return NextResponse.json({ error: "Could not process payment" }, { status: 500 });
  }
}

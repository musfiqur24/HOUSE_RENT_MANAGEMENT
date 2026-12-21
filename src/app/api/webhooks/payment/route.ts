export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";
import { recordPayment } from "@/modules/payments/service";

/** Webhook verifies HMAC signature and uses gateway order id as idempotency key. */
export async function POST(request: NextRequest) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET || "dev-webhook-secret";
  const raw = await request.text();
  const signature = request.headers.get("x-webhook-signature") || "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const valid = signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!valid) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  let body: any;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const gatewayOrderId = String(body.orderId || body.transactionId || "");
  const amountMinor = Math.round(Number(body.amount || 0) * 100);
  const tenancyId = String(body.tenancyId || "");
  if (!gatewayOrderId || !amountMinor || !tenancyId) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

  await connectDB();
  const duplicate = await PaymentModel.findOne({ "gateway.orderId": gatewayOrderId }).lean();
  if (duplicate) return NextResponse.json({ ok: true, duplicate: true });

  const payment = await recordPayment({
    tenancyId,
    amountMinor,
    method: "ONLINE",
    reference: gatewayOrderId,
    source: "GATEWAY",
    note: "Online payment via gateway webhook",
  });
  await PaymentModel.findByIdAndUpdate(payment._id, { gateway: { orderId: gatewayOrderId, verified: true, raw: body } });
  return NextResponse.json({ ok: true, id: String(payment._id) }, { status: 201 });
}

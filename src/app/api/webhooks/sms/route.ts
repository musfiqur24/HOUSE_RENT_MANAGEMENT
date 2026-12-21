export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { applyGatewayStatus } from "@/modules/sms/repository";
import { parseSmsWebhookEvent, verifySmsWebhook } from "@/modules/sms/webhook";

/**
 * SMS Gateway for Android status webhooks.
 *
 * Signature: X-Signature = hex HMAC-SHA256(SMS_WEBHOOK_SECRET, rawBody + X-Timestamp)
 * A shared token (x-webhook-secret header or ?token=) is also accepted for dev/testing.
 *
 * The handler is idempotent and never downgrades a DELIVERED message.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const verification = verifySmsWebhook({
    rawBody,
    timestamp: request.headers.get("x-timestamp"),
    signature: request.headers.get("x-signature"),
    token: request.headers.get("x-webhook-secret") || request.nextUrl.searchParams.get("token"),
    secret: env.SMS_WEBHOOK_SECRET,
  });
  if (!verification.ok) {
    return NextResponse.json({ error: verification.reason }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const outcome = parseSmsWebhookEvent(body);
  if (!outcome.gatewayMessageId || !outcome.status) {
    // Unknown event or missing id: acknowledge so the gateway does not retry forever.
    return NextResponse.json({ ok: true, ignored: true, event: outcome.event });
  }

  const updated = await applyGatewayStatus(outcome.gatewayMessageId, outcome.status, { reason: outcome.reason });
  return NextResponse.json({ ok: true, event: outcome.event, applied: Boolean(updated) });
}

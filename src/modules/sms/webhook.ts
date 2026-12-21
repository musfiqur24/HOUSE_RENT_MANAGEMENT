import { createHmac, timingSafeEqual } from "crypto";

/**
 * SMS Gateway for Android signs webhooks as:
 *   HMAC-SHA256(signingKey, rawBody + X-Timestamp) -> hex X-Signature
 */
export function signSmsWebhook(rawBody: string, timestamp: string, secret: string): string {
  return createHmac("sha256", secret).update(`${rawBody}${timestamp}`).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const left = Buffer.from(a, "hex");
    const right = Buffer.from(b, "hex");
    return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
  } catch {
    return false;
  }
}

function safeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

export type SmsWebhookVerification =
  | { ok: true; method: "SIGNATURE" | "TOKEN" }
  | { ok: false; reason: string };

/**
 * Accepts either the gateway HMAC signature (preferred) or a shared secret token
 * (useful for local testing and for providers that cannot sign).
 */
export function verifySmsWebhook(input: {
  rawBody: string;
  timestamp?: string | null;
  signature?: string | null;
  token?: string | null;
  secret?: string | null;
}): SmsWebhookVerification {
  const secret = input.secret || "";
  if (!secret) return { ok: false, reason: "SMS webhook secret is not configured" };

  if (input.signature && input.timestamp) {
    const expected = signSmsWebhook(input.rawBody, input.timestamp, secret);
    return safeEqualHex(expected, String(input.signature))
      ? { ok: true, method: "SIGNATURE" }
      : { ok: false, reason: "Invalid signature" };
  }
  if (input.token) {
    return safeEqualString(secret, input.token)
      ? { ok: true, method: "TOKEN" }
      : { ok: false, reason: "Invalid token" };
  }
  return { ok: false, reason: "Missing signature or token" };
}

export type SmsWebhookOutcome = {
  event: string;
  gatewayMessageId?: string;
  /** Status implied by the event; SENT and DELIVERED may only move forward. */
  status?: "SENT" | "DELIVERED" | "FAILED";
  reason?: string;
};

/** Maps a gateway webhook envelope to a log update. Unknown events are ignored. */
export function parseSmsWebhookEvent(body: unknown): SmsWebhookOutcome {
  const envelope = (body || {}) as {
    event?: unknown;
    payload?: { messageId?: unknown; reason?: unknown };
  };
  const event = String(envelope.event || "");
  const gatewayMessageId = envelope.payload?.messageId ? String(envelope.payload.messageId) : undefined;
  const reason = envelope.payload?.reason ? String(envelope.payload.reason) : undefined;

  switch (event) {
    case "sms:sent":
      return { event, gatewayMessageId, status: "SENT" };
    case "sms:delivered":
      return { event, gatewayMessageId, status: "DELIVERED" };
    case "sms:failed":
      return { event, gatewayMessageId, status: "FAILED", reason: reason || "Gateway reported a send failure" };
    case "sms:cancelled":
      return { event, gatewayMessageId, status: "FAILED", reason: reason || "Message cancelled on the gateway device" };
    default:
      return { event };
  }
}

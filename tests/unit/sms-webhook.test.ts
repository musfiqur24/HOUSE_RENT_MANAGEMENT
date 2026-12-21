import { describe, expect, it } from "vitest";
import { parseSmsWebhookEvent, signSmsWebhook, verifySmsWebhook } from "@/modules/sms/webhook";

const SECRET = "test-webhook-secret";
const BODY = JSON.stringify({ event: "sms:delivered", payload: { messageId: "gw-1" } });
const TIMESTAMP = "1767225600";

describe("SMS webhook verification", () => {
  it("accepts a valid HMAC signature over rawBody + timestamp", () => {
    const signature = signSmsWebhook(BODY, TIMESTAMP, SECRET);
    expect(verifySmsWebhook({ rawBody: BODY, timestamp: TIMESTAMP, signature, secret: SECRET })).toEqual({
      ok: true,
      method: "SIGNATURE",
    });
  });

  it("rejects a tampered body", () => {
    const signature = signSmsWebhook(BODY, TIMESTAMP, SECRET);
    const result = verifySmsWebhook({ rawBody: `${BODY} `, timestamp: TIMESTAMP, signature, secret: SECRET });
    expect(result.ok).toBe(false);
  });

  it("rejects a wrong secret", () => {
    const signature = signSmsWebhook(BODY, TIMESTAMP, SECRET);
    expect(verifySmsWebhook({ rawBody: BODY, timestamp: TIMESTAMP, signature, secret: "other" }).ok).toBe(false);
  });

  it("accepts a shared token as a fallback", () => {
    expect(verifySmsWebhook({ rawBody: BODY, token: SECRET, secret: SECRET })).toEqual({ ok: true, method: "TOKEN" });
    expect(verifySmsWebhook({ rawBody: BODY, token: "nope", secret: SECRET }).ok).toBe(false);
  });

  it("rejects when nothing is provided or the secret is missing", () => {
    expect(verifySmsWebhook({ rawBody: BODY, secret: SECRET }).ok).toBe(false);
    expect(verifySmsWebhook({ rawBody: BODY, token: SECRET, secret: "" }).ok).toBe(false);
  });
});

describe("SMS webhook event mapping", () => {
  it("maps delivered/sent/failed/cancelled", () => {
    expect(parseSmsWebhookEvent({ event: "sms:delivered", payload: { messageId: "gw-1" } })).toMatchObject({ status: "DELIVERED", gatewayMessageId: "gw-1" });
    expect(parseSmsWebhookEvent({ event: "sms:sent", payload: { messageId: "gw-1" } })).toMatchObject({ status: "SENT" });
    expect(parseSmsWebhookEvent({ event: "sms:failed", payload: { messageId: "gw-1", reason: "No signal" } })).toMatchObject({ status: "FAILED", reason: "No signal" });
    expect(parseSmsWebhookEvent({ event: "sms:cancelled", payload: { messageId: "gw-1" } })).toMatchObject({ status: "FAILED" });
  });

  it("ignores unknown events", () => {
    expect(parseSmsWebhookEvent({ event: "sms:received", payload: { messageId: "x" } })).toEqual({ event: "sms:received" });
  });
});

import { env } from "@/lib/env";

export type SmsSendInput = { to: string; text: string };

export type SmsSendResult =
  | { ok: true; messageId?: string; providerResponse: unknown }
  | { ok: false; retryable: boolean; error: string; providerResponse?: unknown };

/** Pluggable SMS transport. Implementations must never throw for delivery errors. */
export interface SmsProvider {
  send(input: SmsSendInput): Promise<SmsSendResult>;
}

/**
 * "SMS Gateway for Android" (capcom6/android-sms-gateway) Cloud Server API.
 *
 * POST {baseUrl}/messages
 * Authorization: Basic <user:pass>
 * { "textMessage": { "text": "..." }, "phoneNumbers": ["+880..."] }
 *
 * The gateway answers with the queued message id (used later by sms:* webhooks).
 */
export class AndroidGatewayProvider implements SmsProvider {
  constructor(
    private readonly config: {
      baseUrl: string;
      username?: string;
      password?: string;
      timeoutMs?: number;
      fetchImpl?: typeof fetch;
    }
  ) {}

  async send({ to, text }: SmsSendInput): Promise<SmsSendResult> {
    const { baseUrl, username, password } = this.config;
    if (!username || !password) {
      return { ok: false, retryable: false, error: "SMS gateway credentials are not configured (SMS_GATEWAY_USER / SMS_GATEWAY_PASS)" };
    }
    const fetchImpl = this.config.fetchImpl ?? fetch;
    const url = `${baseUrl.replace(/\/+$/, "")}/messages`;
    const auth = Buffer.from(`${username}:${password}`).toString("base64");
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify({
          textMessage: { text },
          phoneNumbers: [to],
          withDeliveryReport: true,
        }),
        signal: AbortSignal.timeout(this.config.timeoutMs ?? 10_000),
      });
      const raw = await response.text();
      let data: unknown = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        data = raw;
      }
      const payload = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
      if (!response.ok) {
        const retryable = response.status >= 500 || response.status === 408 || response.status === 429;
        const detail = payload ? payload.message ?? payload.error : raw;
        return {
          ok: false,
          retryable,
          error: `SMS gateway responded ${response.status}${detail ? `: ${String(detail).slice(0, 300)}` : ""}`,
          providerResponse: data,
        };
      }
      // Documented message representation is { id, state }.
      const messageId = payload ? payload.id ?? payload.messageId : undefined;
      return { ok: true, messageId: messageId ? String(messageId) : undefined, providerResponse: data };
    } catch (error) {
      // Network failure, DNS, timeout: worth retrying with backoff.
      return { ok: false, retryable: true, error: error instanceof Error ? error.message : "SMS gateway request failed" };
    }
  }
}

/** Deterministic dev/test provider. Message ids look like real gateway ids. */
export class MockSmsProvider implements SmsProvider {
  constructor(private readonly options: { fail?: boolean; retryable?: boolean } = {}) {}

  async send({ to, text }: SmsSendInput): Promise<SmsSendResult> {
    if (this.options.fail) {
      return { ok: false, retryable: this.options.retryable ?? true, error: "Mock SMS provider failure" };
    }
    const id = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return { ok: true, messageId: id, providerResponse: { id, state: "Pending", to, length: text.length } };
  }
}

export function getSmsProvider(): SmsProvider {
  if (env.SMS_PROVIDER === "android") {
    return new AndroidGatewayProvider({
      baseUrl: env.SMS_GATEWAY_URL,
      username: env.SMS_GATEWAY_USER,
      password: env.SMS_GATEWAY_PASS,
    });
  }
  return new MockSmsProvider();
}

export type WebhookRegistrationResult = { ok: boolean; registered: string[]; errors: string[] };

/**
 * Registers outbound-status webhooks on the gateway for the given events.
 * Cloud mode endpoint: POST {baseUrl}/webhooks  { url, event }
 */
export async function registerGatewayWebhooks(events: string[], url: string): Promise<WebhookRegistrationResult> {
  if (env.SMS_PROVIDER !== "android") {
    return { ok: true, registered: [], errors: [] };
  }
  if (!env.SMS_GATEWAY_USER || !env.SMS_GATEWAY_PASS) {
    return { ok: false, registered: [], errors: ["SMS_GATEWAY_USER / SMS_GATEWAY_PASS are not configured"] };
  }
  const auth = Buffer.from(`${env.SMS_GATEWAY_USER}:${env.SMS_GATEWAY_PASS}`).toString("base64");
  const endpoint = `${env.SMS_GATEWAY_URL.replace(/\/+$/, "")}/webhooks`;
  const registered: string[] = [];
  const errors: string[] = [];
  for (const event of events) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
        body: JSON.stringify({ url, event }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        errors.push(`${event}: HTTP ${response.status}${detail ? ` ${detail.slice(0, 160)}` : ""}`);
      } else {
        registered.push(event);
      }
    } catch (error) {
      errors.push(`${event}: ${error instanceof Error ? error.message : "request failed"}`);
    }
  }
  return { ok: errors.length === 0, registered, errors };
}

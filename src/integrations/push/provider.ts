import { env } from "@/lib/env";

export type PushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: "default";
};

export type PushResult = { sent: number; failed: Array<{ to: string; error: string }> };

/** Pluggable push transport. Implementations must never throw for delivery errors. */
export interface PushProvider {
  send(messages: PushMessage[]): Promise<PushResult>;
}

const EXPO_TOKEN = /^Expo(nent)?PushToken\[.+\]$/;

/** Expo Push API (works for FCM/APNs through Expo's service). */
export class ExpoPushProvider implements PushProvider {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async send(messages: PushMessage[]): Promise<PushResult> {
    const failed: PushResult["failed"] = [];
    let sent = 0;
    const valid = messages.filter((message) => {
      if (EXPO_TOKEN.test(message.to)) return true;
      failed.push({ to: message.to, error: "Invalid Expo push token" });
      return false;
    });

    for (let index = 0; index < valid.length; index += 100) {
      const batch = valid.slice(index, index + 100);
      try {
        const response = await this.fetchImpl("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(
            batch.map((message) => ({
              to: message.to,
              title: message.title,
              body: message.body,
              data: message.data,
              sound: message.sound || "default",
              priority: "high",
            }))
          ),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => "");
          batch.forEach((message) => failed.push({ to: message.to, error: `Expo push HTTP ${response.status}${detail ? `: ${detail.slice(0, 160)}` : ""}` }));
          continue;
        }
        const json: any = await response.json().catch(() => null);
        const tickets: any[] = Array.isArray(json?.data) ? json.data : [];
        batch.forEach((message, ticketIndex) => {
          const ticket = tickets[ticketIndex];
          if (ticket?.status === "error") {
            failed.push({ to: message.to, error: String(ticket?.details?.error || ticket?.message || "Push ticket error") });
          } else {
            sent += 1;
          }
        });
      } catch (error) {
        batch.forEach((message) => failed.push({ to: message.to, error: error instanceof Error ? error.message : "Push request failed" }));
      }
    }
    return { sent, failed };
  }
}

export class MockPushProvider implements PushProvider {
  async send(messages: PushMessage[]): Promise<PushResult> {
    for (const message of messages) {
      console.log(`[push:mock] -> ${message.to.slice(0, 12)}… ${message.title}: ${message.body}`);
    }
    return { sent: messages.length, failed: [] };
  }
}

export function getPushProvider(): PushProvider {
  return env.PUSH_PROVIDER === "expo" ? new ExpoPushProvider() : new MockPushProvider();
}

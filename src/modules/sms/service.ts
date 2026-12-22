import { env } from "@/lib/env";
import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { getSmsProvider, registerGatewayWebhooks } from "@/integrations/sms/provider";
import { writeAudit } from "@/modules/audit/service";
import { SettingsModel } from "@/modules/settings/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { InvoiceModel } from "@/modules/billing/model";
import { UserModel } from "@/modules/auth/model";
import { maskPhone, normalizePhone } from "./phone";
import { DEFAULT_PAYMENT_SMS_TEMPLATE, renderTemplate } from "./template";
import { nextAttemptAt } from "./retry";
import * as repo from "./repository";

/** SENDING older than this is assumed to be a crashed worker and gets reset by cron. */
export const SMS_STUCK_SENDING_MINUTES = 10;

export type SmsSettings = {
  enabled: boolean;
  template: string;
  offlineWarningHours: number;
  orgName: string;
  currency: string;
};

async function getSettingsDoc(): Promise<any> {
  await connectDB();
  let doc = await SettingsModel.findOne({ key: "singleton" }).lean();
  if (!doc) {
    await SettingsModel.create({ key: "singleton" });
    doc = await SettingsModel.findOne({ key: "singleton" }).lean();
  }
  return doc;
}

export async function getSmsSettings(): Promise<SmsSettings> {
  const doc = await getSettingsDoc();
  return {
    enabled: doc?.sms?.enabled !== false,
    template: doc?.sms?.template || DEFAULT_PAYMENT_SMS_TEMPLATE,
    offlineWarningHours: Number(doc?.sms?.offlineWarningHours) || 24,
    orgName: doc?.orgName || "Home Rental",
    currency: doc?.currency || "BDT",
  };
}

function formatMonth(value: Date | string | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-GB", { month: "long", year: "numeric" });
}

function formatAmount(minor: number, currency: string): string {
  try {
    return formatMoney(minor, currency);
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}

async function notifyAdminsSmsFailure(log: { to?: string; attempts?: number; ownerId?: unknown }, error: string) {
  try {
    const { notifyAdmins } = await import("@/modules/notifications/service");
    await notifyAdmins({
      ownerId: log.ownerId ? String(log.ownerId) : undefined,
      type: "SMS_FAILED",
      titleKey: "notifications.events.SMS_FAILED.title",
      bodyKey: "notifications.events.SMS_FAILED.body",
      params: { phone: maskPhone(log.to), reason: error },
      title: "Payment SMS failed",
      body: `SMS to ${maskPhone(log.to)} failed after ${log.attempts ?? 0} attempt(s): ${error}`,
      link: "/admin/messages",
    });
  } catch (notifyError) {
    console.error("[sms] could not notify admins", notifyError);
  }
}

/**
 * Sends one SMS log through the provider and records the outcome.
 * Returns the resulting action. Never throws for provider failures.
 */
export async function processSmsLog(id: string): Promise<"SENT" | "RETRY" | "FAILED" | "SKIPPED"> {
  const claimed: any = await repo.claimSmsLogForSend(id);
  if (!claimed) return "SKIPPED";

  let result;
  try {
    result = await getSmsProvider().send({ to: claimed.to, text: claimed.body });
  } catch (error) {
    result = { ok: false as const, retryable: true, error: error instanceof Error ? error.message : "Unknown SMS provider error" };
  }

  if (result.ok) {
    await repo.markSmsSent(id, { gatewayMessageId: result.messageId, providerResponse: result.providerResponse });
    return "SENT";
  }

  const attempts = Number(claimed.attempts || 1);
  if (result.retryable && attempts < env.SMS_MAX_ATTEMPTS) {
    await repo.markSmsRetry(id, {
      lastError: result.error,
      nextAttemptAt: nextAttemptAt(attempts),
      providerResponse: result.providerResponse,
    });
    return "RETRY";
  }

  await repo.markSmsFailed(id, { lastError: result.error, providerResponse: result.providerResponse });
  await notifyAdminsSmsFailure(claimed, result.error);
  return "FAILED";
}

/**
 * Enqueues the "payment received" SMS for a CONFIRMED payment.
 *
 * Called AFTER the payment transaction commits. It is deliberately defensive:
 * every failure is swallowed and logged, so an SMS problem can never fail or
 * roll back a payment. The unique index on (relatedType, relatedId) guarantees
 * one SMS per payment even if this runs twice.
 */
export async function queuePaymentReceivedSms(input: { payment: any; tenancy?: any; invoiceLink?: string }): Promise<string | null> {
  try {
    const settings = await getSmsSettings();
    if (!settings.enabled) return null;

    const tenancy = input.tenancy ?? (await TenancyModel.findById(input.payment.tenancyId).lean());
    if (!tenancy) return null;

    const [profile, apartment, user, invoice] = await Promise.all([
      TenantProfileModel.findById(tenancy.tenantProfileId).lean(),
      ApartmentModel.findById(tenancy.apartmentId).lean(),
      UserModel.findById(tenancy.userId).lean(),
      input.payment.invoiceId ? InvoiceModel.findById(input.payment.invoiceId).lean() : Promise.resolve(null),
    ]);

    const rawPhone = (profile as any)?.phone || (user as any)?.phone || "";
    const to = normalizePhone(rawPhone);
    const allocatedPeriods = (input.payment.receiptSnapshot?.allocations || [])
      .map((allocation: any) => allocation.period)
      .filter(Boolean);
    const body = renderTemplate(settings.template, {
      tenantName: (profile as any)?.fullName || (user as any)?.name || "Tenant",
      amount: formatAmount(Number(input.payment.amount || 0), settings.currency),
      month: allocatedPeriods.length > 0 ? allocatedPeriods.join(", ") : (invoice as any)?.period || formatMonth(input.payment.paidAt),
      unit: (apartment as any)?.unitCode || "—",
      receiptNo: input.payment.receiptNo || "—",
      invoiceLink: input.invoiceLink || "",
      orgName: settings.orgName,
    });

    const relatedId = String(input.payment._id);
    if (!to) {
      const { log } = await repo.createSmsLogOnce({
        ownerId: (tenancy as any).ownerId,
        to: String(rawPhone || "unknown"),
        body,
        status: "FAILED",
        lastError: "Invalid phone number",
        relatedType: "PAYMENT",
        relatedId,
        tenancyId: tenancy._id,
      });
      await notifyAdminsSmsFailure({ to: rawPhone, attempts: 0, ownerId: (tenancy as any).ownerId }, "Invalid tenant phone number (expected E.164, e.g. +8801712345678)");
      return log ? String((log as any)._id) : null;
    }

    const { log, created } = await repo.createSmsLogOnce({
      ownerId: (tenancy as any).ownerId,
      to,
      body,
      status: "QUEUED",
      attempts: 0,
      nextAttemptAt: new Date(),
      relatedType: "PAYMENT",
      relatedId,
      tenancyId: tenancy._id,
    });
    if (created && log) {
      // Fire-and-forget: cron retries anything that does not finish here.
      void processSmsLog(String((log as any)._id)).catch((error) => console.error("[sms] background send failed", error));
    }
    return log ? String((log as any)._id) : null;
  } catch (error) {
    console.error("[sms] failed to enqueue payment SMS (payment is unaffected)", error);
    return null;
  }
}

/** Cron entrypoint: resets stuck SENDING rows, then processes due QUEUED rows. */
export async function retryDueSms(options: { limit?: number; now?: Date } = {}) {
  const now = options.now ?? new Date();
  const reset = await repo.resetStuckSending(new Date(now.getTime() - SMS_STUCK_SENDING_MINUTES * 60_000), now);
  const due = await repo.findDueSmsLogs(now, options.limit ?? 20);
  const counters = { reset, processed: 0, sent: 0, retried: 0, failed: 0, skipped: 0 };
  for (const log of due) {
    counters.processed += 1;
    let outcome: "SENT" | "RETRY" | "FAILED" | "SKIPPED" = "SKIPPED";
    try {
      outcome = await processSmsLog(String((log as any)._id));
    } catch (error) {
      console.error("[sms] retry failed for log", String((log as any)._id), error);
    }
    if (outcome === "SENT") counters.sent += 1;
    else if (outcome === "RETRY") counters.retried += 1;
    else if (outcome === "FAILED") counters.failed += 1;
    else counters.skipped += 1;
  }
  return counters;
}

export async function updateSmsSettings(
  actorId: string,
  input: { enabled: boolean; template: string; offlineWarningHours: number }
) {
  await connectDB();
  const before = await getSmsSettings();
  await SettingsModel.findOneAndUpdate(
    { key: "singleton" },
    {
      $set: {
        "sms.enabled": input.enabled,
        "sms.template": input.template,
        "sms.offlineWarningHours": input.offlineWarningHours,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  await writeAudit({
    actorId,
    action: "sms.settings_update",
    entityType: "Settings",
    entityId: "singleton",
    before: { enabled: before.enabled, template: before.template, offlineWarningHours: before.offlineWarningHours },
    after: input,
  });
  return getSmsSettings();
}

export async function sendTestSms(actorId: string, phone: string, body?: string) {
  const to = normalizePhone(phone);
  if (!to) throw new AppError("Invalid phone number. Use E.164 or a Bangladesh mobile, e.g. 01712345678", 400, "INVALID_PHONE");
  const settings = await getSmsSettings();
  const text = body?.trim() || `Test SMS from ${settings.orgName}. The payment SMS gateway is working.`;
  const relatedId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { log } = await repo.createSmsLogOnce({
    to,
    body: text,
    status: "QUEUED",
    attempts: 0,
    nextAttemptAt: new Date(),
    relatedType: "TEST",
    relatedId,
    isTest: true,
    sentBy: actorId,
  });
  if (!log) throw new AppError("Could not create test SMS", 500, "INTERNAL_ERROR");
  await writeAudit({
    actorId,
    action: "sms.test_send",
    entityType: "SmsLog",
    entityId: String((log as any)._id),
    after: { to: maskPhone(to) },
  });
  const outcome = await processSmsLog(String((log as any)._id));
  const messages = {
    SENT: `Test SMS sent to ${maskPhone(to)}`,
    RETRY: "Gateway unavailable; the test SMS will be retried by cron",
    FAILED: "Test SMS failed. Check the gateway phone and credentials.",
    SKIPPED: "Test SMS was already processed",
  } as const;
  return { outcome, logId: String((log as any)._id), message: messages[outcome] };
}

export async function resendSms(actorId: string, id: string) {
  const before: any = await repo.getSmsLog(id);
  if (!before) throw new AppError("SMS log not found", 404, "NOT_FOUND");
  if (before.status !== "FAILED") throw new AppError("Only a FAILED SMS can be resent", 409, "INVALID_STATUS");
  const updated = await repo.requeueSmsLog(id);
  if (!updated) throw new AppError("SMS could not be requeued", 409, "INVALID_STATUS");
  await writeAudit({
    actorId,
    action: "sms.resend",
    entityType: "SmsLog",
    entityId: id,
    before: { status: before.status, attempts: before.attempts },
    after: { status: "QUEUED" },
  });
  void processSmsLog(id).catch((error) => console.error("[sms] resend failed", error));
  return updated;
}

export async function cancelSms(actorId: string, id: string) {
  const before: any = await repo.getSmsLog(id);
  if (!before) throw new AppError("SMS log not found", 404, "NOT_FOUND");
  if (!["QUEUED", "FAILED"].includes(before.status)) {
    throw new AppError("Only a queued or failed SMS can be cancelled", 409, "INVALID_STATUS");
  }
  const updated = await repo.cancelSmsLog(id);
  if (!updated) throw new AppError("SMS could not be cancelled", 409, "INVALID_STATUS");
  await writeAudit({
    actorId,
    action: "sms.cancel",
    entityType: "SmsLog",
    entityId: id,
    before: { status: before.status },
    after: { status: "FAILED", lastError: "Cancelled by admin" },
  });
  return updated;
}

export async function registerSmsWebhooks(actorId: string) {
  const url = `${env.APP_URL.replace(/\/+$/, "")}/api/webhooks/sms`;
  const events = ["sms:sent", "sms:delivered", "sms:failed", "sms:cancelled"];
  const result = await registerGatewayWebhooks(events, url);
  await writeAudit({
    actorId,
    action: "sms.register_webhooks",
    entityType: "Settings",
    entityId: "singleton",
    after: { url, ...result },
  });
  if (!result.ok) {
    throw new AppError(result.errors.join("; ") || "Could not register webhooks on the gateway", 502, "GATEWAY_ERROR");
  }
  return { ...result, url };
}

/** Warning shown in admin settings when the gateway phone may be offline. */
export async function getSmsHealthWarning(): Promise<string | null> {
  const settings = await getSmsSettings();
  if (!settings.enabled) return null;
  const latest: any = await repo.findLatestSuccessfulSms();
  if (!latest) return "No SMS has been sent successfully yet. Check that the gateway phone is online.";
  const last = latest.deliveredAt || latest.sentAt || latest.updatedAt;
  const hours = (Date.now() - new Date(last).getTime()) / 3_600_000;
  if (hours >= settings.offlineWarningHours) {
    return `No SMS sent successfully for ${Math.floor(hours)}h. The gateway phone may be offline or out of balance.`;
  }
  return null;
}

/** Payment id -> SMS status, for badges on payment/receipt rows. */
export async function getPaymentSmsStatuses(paymentIds: string[]): Promise<Map<string, string>> {
  const logs = await repo.listSmsLogsForRelated("PAYMENT", paymentIds);
  return new Map(logs.map((log: any) => [String(log.relatedId), String(log.status)]));
}

export async function getPaymentSmsStatus(paymentId: string): Promise<string | null> {
  const log: any = await repo.getSmsLogForRelated("PAYMENT", paymentId);
  return log ? String(log.status) : null;
}

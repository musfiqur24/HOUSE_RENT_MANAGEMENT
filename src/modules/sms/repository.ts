import { connectDB } from "@/lib/db";
import { isDuplicateKeyError } from "./errors";
import { SmsLogModel } from "./model";

/**
 * Inserts an SMS log, relying on the unique (relatedType, relatedId) index for
 * idempotency. Returns the existing row when the SMS was already queued.
 */
export async function createSmsLogOnce(data: Record<string, unknown>) {
  await connectDB();
  try {
    const log = await SmsLogModel.create(data);
    return { log, created: true as const };
  } catch (error) {
    if (!isDuplicateKeyError(error) || !data.relatedType || !data.relatedId) throw error;
    const existing = await SmsLogModel.findOne({ relatedType: data.relatedType, relatedId: String(data.relatedId) }).lean();
    return { log: existing, created: false as const };
  }
}

export async function getSmsLog(id: string) {
  await connectDB();
  return SmsLogModel.findById(id).lean();
}

export async function listSmsLogs(filter: Record<string, unknown> = {}, limit = 100) {
  await connectDB();
  return SmsLogModel.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
}

export async function listSmsLogsForRelated(relatedType: string, relatedIds: string[]) {
  if (!relatedIds.length) return [];
  await connectDB();
  return SmsLogModel.find({ relatedType, relatedId: { $in: relatedIds.map(String) } }).lean();
}

export async function getSmsLogForRelated(relatedType: string, relatedId: string) {
  await connectDB();
  return SmsLogModel.findOne({ relatedType, relatedId: String(relatedId) }).lean();
}

/** Atomically moves QUEUED -> SENDING and increments the attempt counter. */
export async function claimSmsLogForSend(id: string, now: Date = new Date()) {
  await connectDB();
  return SmsLogModel.findOneAndUpdate(
    {
      _id: id,
      status: "QUEUED",
      $or: [{ nextAttemptAt: { $exists: false } }, { nextAttemptAt: null }, { nextAttemptAt: { $lte: now } }],
    },
    { $set: { status: "SENDING" }, $inc: { attempts: 1 } },
    { new: true }
  ).lean();
}

export async function markSmsSent(id: string, input: { gatewayMessageId?: string; providerResponse?: unknown }) {
  await connectDB();
  return SmsLogModel.findByIdAndUpdate(
    id,
    {
      $set: {
        status: "SENT",
        sentAt: new Date(),
        nextAttemptAt: null,
        lastError: null,
        ...(input.gatewayMessageId ? { gatewayMessageId: input.gatewayMessageId } : {}),
        ...(input.providerResponse !== undefined ? { providerResponse: input.providerResponse } : {}),
      },
    },
    { new: true }
  ).lean();
}

export async function markSmsRetry(id: string, input: { lastError: string; nextAttemptAt: Date; providerResponse?: unknown }) {
  await connectDB();
  return SmsLogModel.findByIdAndUpdate(
    id,
    {
      $set: {
        status: "QUEUED",
        lastError: input.lastError,
        nextAttemptAt: input.nextAttemptAt,
        ...(input.providerResponse !== undefined ? { providerResponse: input.providerResponse } : {}),
      },
    },
    { new: true }
  ).lean();
}

export async function markSmsFailed(id: string, input: { lastError: string; providerResponse?: unknown }) {
  await connectDB();
  return SmsLogModel.findByIdAndUpdate(
    id,
    {
      $set: {
        status: "FAILED",
        lastError: input.lastError,
        nextAttemptAt: null,
        ...(input.providerResponse !== undefined ? { providerResponse: input.providerResponse } : {}),
      },
    },
    { new: true }
  ).lean();
}

/**
 * Applies a webhook status by gateway message id.
 * DELIVERED is terminal: SENT/FAILED events can never downgrade it.
 * Repeated deliveries are no-ops (idempotent).
 */
export async function applyGatewayStatus(
  gatewayMessageId: string,
  status: "SENT" | "DELIVERED" | "FAILED",
  detail?: { reason?: string }
) {
  await connectDB();
  if (status === "DELIVERED") {
    return SmsLogModel.findOneAndUpdate(
      { gatewayMessageId, status: { $ne: "DELIVERED" } },
      { $set: { status: "DELIVERED", deliveredAt: new Date(), nextAttemptAt: null } },
      { new: true }
    ).lean();
  }
  if (status === "SENT") {
    return SmsLogModel.findOneAndUpdate(
      { gatewayMessageId, status: { $nin: ["DELIVERED", "SENT"] } },
      { $set: { status: "SENT", sentAt: new Date(), nextAttemptAt: null } },
      { new: true }
    ).lean();
  }
  return SmsLogModel.findOneAndUpdate(
    { gatewayMessageId, status: { $ne: "DELIVERED" } },
    { $set: { status: "FAILED", lastError: detail?.reason || "Gateway reported failure", nextAttemptAt: null } },
    { new: true }
  ).lean();
}

export async function findDueSmsLogs(now: Date, limit = 20) {
  await connectDB();
  return SmsLogModel.find({
    status: "QUEUED",
    $or: [{ nextAttemptAt: { $exists: false } }, { nextAttemptAt: null }, { nextAttemptAt: { $lte: now } }],
  })
    .sort({ nextAttemptAt: 1 })
    .limit(limit)
    .lean();
}

/** SENDING rows older than the cutoff are presumed crashed mid-send. */
export async function resetStuckSending(cutoff: Date, now: Date = new Date()) {
  await connectDB();
  const result = await SmsLogModel.updateMany(
    { status: "SENDING", updatedAt: { $lt: cutoff } },
    { $set: { status: "QUEUED", nextAttemptAt: now, lastError: "Reset after being stuck in SENDING" } }
  );
  return result.modifiedCount ?? 0;
}

export async function requeueSmsLog(id: string) {
  await connectDB();
  return SmsLogModel.findOneAndUpdate(
    { _id: id, status: "FAILED" },
    { $set: { status: "QUEUED", nextAttemptAt: new Date(), lastError: null, attempts: 0 } },
    { new: true }
  ).lean();
}

export async function cancelSmsLog(id: string) {
  await connectDB();
  return SmsLogModel.findOneAndUpdate(
    { _id: id, status: { $in: ["QUEUED", "FAILED"] } },
    { $set: { status: "FAILED", lastError: "Cancelled by admin", nextAttemptAt: null } },
    { new: true }
  ).lean();
}

export async function findLatestSuccessfulSms() {
  await connectDB();
  return SmsLogModel.findOne({ status: { $in: ["SENT", "DELIVERED"] } }).sort({ sentAt: -1, updatedAt: -1 }).lean();
}

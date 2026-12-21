import { Schema, model, models } from "mongoose";

export const SMS_STATUSES = ["QUEUED", "SENDING", "SENT", "DELIVERED", "FAILED"] as const;
export type SmsStatus = (typeof SMS_STATUSES)[number];

const smsLogSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    to: { type: String, required: true, index: true },
    body: { type: String, required: true },
    status: { type: String, enum: SMS_STATUSES, default: "QUEUED", index: true },
    gatewayMessageId: { type: String, index: true },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, index: true },
    lastError: { type: String },
    relatedType: { type: String, index: true },
    relatedId: { type: String },
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", index: true },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    sentBy: { type: Schema.Types.ObjectId, ref: "User" },
    providerResponse: { type: Schema.Types.Mixed },
    isTest: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// A single related record (e.g. one payment) can only ever produce one SMS row.
// relatedId is required by the filter so older ad-hoc logs without it are excluded.
smsLogSchema.index(
  { relatedType: 1, relatedId: 1 },
  {
    unique: true,
    partialFilterExpression: { relatedType: { $type: "string" }, relatedId: { $type: "string" } },
    name: "one_sms_per_related_record",
  }
);
smsLogSchema.index({ status: 1, nextAttemptAt: 1 });

export const SmsLogModel = models.SmsLog || model("SmsLog", smsLogSchema, "smslogs");

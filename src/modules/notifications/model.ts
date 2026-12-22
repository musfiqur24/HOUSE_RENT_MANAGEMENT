import { Schema, model, models } from "mongoose";

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, required: true },
    // Legacy/frozen text. New system notifications also carry a message key +
    // params so they render in the recipient's current language.
    title: { type: String, required: true },
    body: { type: String },
    titleKey: { type: String },
    bodyKey: { type: String },
    params: { type: Schema.Types.Mixed },
    link: { type: String },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
    channel: { type: String, enum: ["IN_APP", "SMS", "EMAIL", "PUSH"], default: "IN_APP" },
    meta: { type: Schema.Types.Mixed },
    tenantScopeId: { type: Schema.Types.ObjectId, ref: "Tenancy", index: true },
  },
  { timestamps: true }
);
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });

const announcementSchema = new Schema(
  {
    // null/absent = platform-wide announcement created by the super admin.
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    titleEn: { type: String },
    titleBn: { type: String },
    bodyEn: { type: String },
    bodyBn: { type: String },
    target: {
      type: { type: String, enum: ["ALL", "BUILDING", "FLOOR", "APARTMENTS"], default: "ALL" },
      ids: { type: [Schema.Types.ObjectId], default: [] },
    },
    publishAt: { type: Date, default: Date.now, index: true },
    expiresAt: { type: Date },
    fanoutAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    sendSms: { type: Boolean, default: false },
    attachmentUrl: { type: String },
  },
  { timestamps: true }
);
announcementSchema.index({ publishAt: 1, expiresAt: 1 });

export const NotificationModel = models.Notification || model("Notification", notificationSchema);
export const AnnouncementModel = models.Announcement || model("Announcement", announcementSchema);
// SmsLog lives in the SMS module; re-exported for backwards-compatible imports.
export { SmsLogModel } from "@/modules/sms/model";

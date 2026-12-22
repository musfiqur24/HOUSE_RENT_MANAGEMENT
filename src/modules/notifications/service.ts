import { connectDB } from "@/lib/db";
import { ownerFilter, type Viewer } from "@/lib/access";
import { getSmsProvider } from "@/integrations/sms/provider";
import { getPushProvider } from "@/integrations/push/provider";
import { normalizePhone } from "@/modules/sms/phone";
import { AnnouncementModel, NotificationModel, SmsLogModel } from "./model";
import { TenancyModel } from "@/modules/tenancies/model";
import { UserModel } from "@/modules/auth/model";
import { ApartmentModel } from "@/modules/properties/model";
import { DeviceModel } from "@/modules/mobile-auth/model";
import { pdfTranslator } from "@/i18n/messages";

export type NotifyInput = {
  userIds: string[];
  type: string;
  title: string;
  body?: string;
  titleKey?: string;
  bodyKey?: string;
  params?: Record<string, string | number>;
  link?: string;
  channel?: "IN_APP" | "SMS" | "EMAIL" | "PUSH";
  sentBy?: string;
  ownerId?: string;
  sendSms?: boolean;
  tenantScopeId?: string;
  tenantScopes?: Record<string, string>;
};

/** Creates notifications for the owning admin (or all admins when no owner is given). */
export async function notifyAdmins(input: Omit<NotifyInput, "userIds">) {
  await connectDB();
  const query: Record<string, unknown> = { role: { $in: ["ADMIN", "SUPER_ADMIN"] }, isActive: true };
  if (input.ownerId) query._id = input.ownerId;
  const admins = await UserModel.find(query).select("_id").lean();
  await notifyUsers({ ...input, userIds: admins.map((admin: any) => String(admin._id)) });
}

/** Creates notifications for given users and optionally sends SMS (batched inserts). */
export async function notifyUsers(input: NotifyInput) {
  await connectDB();
  const uniqueIds = [...new Set(input.userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  // Respect per-user mute preferences.
  const users = await UserModel.find({ _id: { $in: uniqueIds } }).select("_id notificationPrefs phone locale role").lean();
  const recipients = users.filter((user: any) => !(user.notificationPrefs?.mutedTypes || []).includes(input.type));

  const docs = recipients.map((user: any) => ({
    userId: user._id,
    type: input.type,
    title: input.title,
    body: input.body,
    titleKey: input.titleKey,
    bodyKey: input.bodyKey,
    params: input.params,
    link: input.link,
    channel: input.channel || "IN_APP",
    tenantScopeId: input.tenantScopes?.[String(user._id)] ?? input.tenantScopeId,
  }));
  const inserted: any[] = [];
  for (let index = 0; index < docs.length; index += 500) {
    const created = await NotificationModel.insertMany(docs.slice(index, index + 500));
    inserted.push(...created);
  }
  try {
    await deliverPushNotifications(inserted, recipients as any[]);
  } catch (error) {
    console.error("[notifications] push delivery failed (notification saved)", error);
  }

  if (input.sendSms) {
    const provider = getSmsProvider();
    for (const user of recipients as any[]) {
      const body = `${input.title}: ${input.body || ""}`.trim();
      const to = normalizePhone(user.phone || "");
      if (!to) {
        await SmsLogModel.create({
          ownerId: input.ownerId,
          to: user.phone || "unknown",
          body,
          status: "FAILED",
          lastError: "Invalid phone number",
          sentBy: input.sentBy,
          relatedType: input.type,
        });
        continue;
      }
      const result = await provider.send({ to, text: body });
      await SmsLogModel.create({
        ownerId: input.ownerId,
        to,
        body,
        status: result.ok ? "SENT" : "FAILED",
        gatewayMessageId: result.ok ? result.messageId : undefined,
        lastError: result.ok ? undefined : result.error,
        providerResponse: result.providerResponse,
        sentAt: result.ok ? new Date() : undefined,
        sentBy: input.sentBy,
        relatedType: input.type,
      });
    }
  }
}

/** Sends Expo/FCM push for freshly created notifications; never throws into callers. */
async function deliverPushNotifications(docs: any[], users: any[]) {
  if (!docs.length || !users.length) return;
  const devices = await DeviceModel.find({ userId: { $in: users.map((user) => user._id) }, pushToken: { $type: "string" } })
    .select("userId pushToken")
    .lean();
  if (!devices.length) return;
  const userById = new Map(users.map((user) => [String(user._id), user]));
  const messages: Array<{ to: string; title: string; body: string; data: Record<string, string> }> = [];
  for (const doc of docs) {
    const user: any = userById.get(String(doc.userId));
    if (!user) continue;
    const translator = pdfTranslator(user.locale === "bn" ? "bn" : "en");
    const title = doc.titleKey ? translator(doc.titleKey, doc.params) : doc.title;
    const body = doc.bodyKey ? translator(doc.bodyKey, doc.params) : doc.body || "";
    for (const device of devices as any[]) {
      if (String(device.userId) !== String(doc.userId) || !device.pushToken) continue;
      messages.push({
        to: device.pushToken,
        title,
        body,
        data: { link: safeNotificationLink(doc.link, user.role) || "", notificationId: String(doc._id) },
      });
    }
  }
  if (!messages.length) return;
  const result = await getPushProvider().send(messages);
  if (result.failed.length) {
    await DeviceModel.updateMany({ pushToken: { $in: result.failed.map((failure) => failure.to) } }, { $unset: { pushToken: "" } });
  }
}

/** Returns apartment IDs targeted by an announcement target definition. */
async function resolveTargetApartments(target: { type: string; ids: string[] }, viewer?: Viewer) {
  const scope = viewer ? ownerFilter(viewer) : {};
  if (target.type === "ALL") {
    const all = await ApartmentModel.find({ isArchived: { $ne: true }, ...scope }).select("_id").lean();
    return all.map((apartment: any) => String(apartment._id));
  }
  if (target.type === "APARTMENTS") {
    const units = await ApartmentModel.find({ _id: { $in: target.ids }, ...scope }).select("_id").lean();
    return units.map((apartment: any) => String(apartment._id));
  }
  if (target.type === "FLOOR") {
    const units = await ApartmentModel.find({ floorId: { $in: target.ids }, ...scope }).select("_id").lean();
    return units.map((apartment: any) => String(apartment._id));
  }
  if (target.type === "BUILDING") {
    const units = await ApartmentModel.find({ buildingId: { $in: target.ids }, ...scope }).select("_id").lean();
    return units.map((apartment: any) => String(apartment._id));
  }
  return [];
}

/** Publishes an announcement (bilingual, optional schedule/expiry) and fans out notifications. */
export async function createAnnouncement(actorId: string, input: any, viewer?: Viewer) {
  await connectDB();
  const publishAt = input.publishAt ? new Date(input.publishAt) : new Date();
  const ids = input.targetIds ? String(input.targetIds).split(",").map((value: string) => value.trim()).filter(Boolean) : [];
  const ownerId = viewer && viewer.role !== "SUPER_ADMIN" ? viewer.sub : undefined;
  const titleEn = input.titleEn || input.title || "";
  const titleBn = input.titleBn || titleEn;
  const bodyEn = input.bodyEn || input.body || "";
  const bodyBn = input.bodyBn || bodyEn;

  const announcement = await AnnouncementModel.create({
    ownerId,
    title: titleEn || titleBn,
    body: bodyEn || bodyBn,
    titleEn,
    titleBn,
    bodyEn,
    bodyBn,
    target: { type: input.targetType, ids },
    publishAt,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
    createdBy: actorId,
    sendSms: !!input.sendSms,
  });

  // Scheduled announcements fan out when published; immediate ones now.
  if (publishAt.getTime() <= Date.now() + 1000) {
    await fanOutAnnouncement(String(announcement._id), { type: input.targetType, ids }, {
      actorId,
      viewer,
      ownerId,
      sendSms: !!input.sendSms,
      title: titleEn || titleBn,
      body: bodyEn || bodyBn,
    });
    await AnnouncementModel.updateOne({ _id: announcement._id }, { $set: { fanoutAt: new Date() } });
  }
  return announcement;
}

/** Cron: fans out announcements whose scheduled publish time has passed (once each). */
export async function publishScheduledAnnouncements(limit = 20) {
  await connectDB();
  const due = await AnnouncementModel.find({ publishAt: { $lte: new Date() }, fanoutAt: { $exists: false } }).limit(limit).lean();
  let count = 0;
  for (const announcement of due as any[]) {
    try {
      const viewer = announcement.ownerId ? ({ sub: String(announcement.ownerId), role: "ADMIN" as const }) : undefined;
      await fanOutAnnouncement(
        String(announcement._id),
        { type: announcement.target.type, ids: (announcement.target.ids || []).map(String) },
        {
          ownerId: announcement.ownerId ? String(announcement.ownerId) : undefined,
          viewer,
          sendSms: !!announcement.sendSms,
          title: announcement.titleEn || announcement.title,
          body: announcement.bodyEn || announcement.body,
        }
      );
      await AnnouncementModel.updateOne({ _id: announcement._id, fanoutAt: { $exists: false } }, { $set: { fanoutAt: new Date() } });
      count += 1;
    } catch (error) {
      console.error("[notifications] scheduled announcement fan-out failed", String(announcement._id), error);
    }
  }
  return count;
}

/** Creates one notification per targeted active tenant. Safe to run twice (batch inserts only). */
export async function fanOutAnnouncement(
  announcementId: string,
  target: { type: string; ids: string[] },
  options: { actorId?: string; viewer?: Viewer; ownerId?: string; sendSms?: boolean; title?: string; body?: string } = {}
) {
  await connectDB();
  const apartmentIds = await resolveTargetApartments(target, options.viewer);
  const activeTenancies = await TenancyModel.find({
    status: "ACTIVE",
    apartmentId: { $in: apartmentIds },
    ...(options.viewer ? ownerFilter(options.viewer) : {}),
  }).lean();
  const tenantScopes: Record<string, string> = {};
  for (const tenancy of activeTenancies as any[]) tenantScopes[String(tenancy.userId)] = String(tenancy._id);
  await notifyUsers({
    userIds: activeTenancies.map((tenancy: any) => String(tenancy.userId)),
    type: "ANNOUNCEMENT",
    title: options.title || "New announcement",
    body: options.body || "",
    titleKey: "notifications.events.ANNOUNCEMENT.title",
    bodyKey: "notifications.events.ANNOUNCEMENT.body",
    params: { announcementId },
    link: `/portal/announcements/${announcementId}`,
    sentBy: options.actorId,
    ownerId: options.ownerId,
    sendSms: options.sendSms,
    tenantScopes,
  });
  return activeTenancies.length;
}

/** Tenant-visible announcements: targeted to their apartment and published during active tenancy. */
export async function listAnnouncementsForTenant(tenancy: { apartmentId: string; startDate: Date; ownerId?: string }) {
  await connectDB();
  const all = await AnnouncementModel.find({
    publishAt: { $lte: new Date() },
    $and: [
      ...(tenancy.ownerId ? [{ $or: [{ ownerId: tenancy.ownerId }, { ownerId: { $exists: false } }, { ownerId: null }] }] : []),
      { $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gte: new Date() } }] },
    ],
  }).sort({ publishAt: -1 }).lean();

  return all.filter((announcement: any) => {
    if (announcement.publishAt < new Date(tenancy.startDate)) return false;
    if (announcement.target.type === "ALL") return true;
    return (announcement.target.ids || []).map(String).includes(String(tenancy.apartmentId));
  });
}

/** Notifications visible to a user. Tenants only see rows scoped to their active tenancy. */
export async function listNotificationsForUser(
  user: { sub: string; role: string; tenancyId?: string },
  options: { limit?: number; skip?: number; unreadOnly?: boolean } = {}
) {
  await connectDB();
  const query: Record<string, any> = { userId: user.sub };
  if (user.role === "TENANT") {
    // Only this tenancy's notifications (or legacy rows created after it started).
    const tenancy: any = user.tenancyId
      ? await TenancyModel.findById(user.tenancyId).select("startDate").lean()
      : null;
    query.$or = [
      { tenantScopeId: user.tenancyId },
      { tenantScopeId: { $exists: false }, createdAt: { $gte: tenancy?.startDate ?? new Date() } },
    ];
  }
  if (options.unreadOnly) query.isRead = false;
  const limit = Math.min(options.limit ?? 20, 100);
  const [items, unread, total] = await Promise.all([
    NotificationModel.find(query).sort({ createdAt: -1 }).skip(options.skip ?? 0).limit(limit).lean(),
    NotificationModel.countDocuments({ ...query, isRead: false }),
    NotificationModel.countDocuments(query),
  ]);
  return { items, unread, total };
}

/** Marks one notification read, scoped to the owner. */
export async function markNotificationRead(userId: string, id: string) {
  await connectDB();
  return NotificationModel.findOneAndUpdate({ _id: id, userId }, { isRead: true, readAt: new Date() }, { new: true }).lean();
}

export async function markAllNotificationsRead(userId: string) {
  await connectDB();
  const result = await NotificationModel.updateMany({ userId, isRead: false }, { isRead: true, readAt: new Date() });
  return result.modifiedCount;
}

/** Only allow deep links a role is allowed to open; the target page re-checks access too. */
export function safeNotificationLink(link: unknown, role: string): string | null {
  const value = typeof link === "string" ? link : "";
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (role === "TENANT") return value.startsWith("/portal/") || value.startsWith("/i/") ? value : null;
  return value.startsWith("/admin/") || value.startsWith("/portal/") ? value : null;
}

/** Announcement text in the reader's language, falling back to the other language. */
export function localizedAnnouncement(announcement: any, locale: string) {
  const english = {
    title: announcement?.titleEn || announcement?.title || "",
    body: announcement?.bodyEn || announcement?.body || "",
  };
  const bangla = {
    title: announcement?.titleBn || announcement?.title || "",
    body: announcement?.bodyBn || announcement?.body || "",
  };
  const preferred = locale === "bn" ? bangla : english;
  const other = locale === "bn" ? english : bangla;
  const hasPreferred = Boolean(preferred.title && preferred.body);
  return hasPreferred ? { ...preferred, fallback: false } : { ...other, fallback: true };
}

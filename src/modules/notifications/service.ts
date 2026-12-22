import { connectDB } from "@/lib/db";
import { ownerFilter, type Viewer } from "@/lib/access";
import { getSmsProvider } from "@/integrations/sms/provider";
import { normalizePhone } from "@/modules/sms/phone";
import { AnnouncementModel, NotificationModel, SmsLogModel } from "./model";
import { TenancyModel } from "@/modules/tenancies/model";
import { TenantProfileModel } from "@/modules/tenancies/model";
import { UserModel } from "@/modules/auth/model";
import { ApartmentModel, FloorModel } from "@/modules/properties/model";

/** Creates notifications for the owning admin (or all admins when no owner is given). */
export async function notifyAdmins(input: { ownerId?: string; type: string; title: string; body: string; link?: string; sentBy?: string; sendSms?: boolean }) {
  await connectDB();
  const query: Record<string, unknown> = { role: { $in: ["ADMIN", "SUPER_ADMIN"] }, isActive: true };
  if (input.ownerId) query._id = input.ownerId;
  const admins = await UserModel.find(query).select("_id").lean();
  await notifyUsers({ userIds: admins.map((a: any) => String(a._id)), ...input });
}

/** Creates notifications for given users and optionally sends SMS. */
export async function notifyUsers(input: {
  userIds: string[];
  type: string;
  title: string;
  body: string;
  link?: string;
  channel?: "IN_APP" | "SMS" | "EMAIL" | "PUSH";
  sentBy?: string;
  ownerId?: string;
  sendSms?: boolean;
}) {
  await connectDB();
  const docs = input.userIds.map((id) => ({
    userId: id,
    type: input.type,
    title: input.title,
    body: input.body,
    link: input.link,
    channel: input.channel || "IN_APP",
  }));
  if (docs.length) await NotificationModel.insertMany(docs);
  if (input.sendSms) {
    const users = await UserModel.find({ _id: { $in: input.userIds } }).lean();
    const provider = getSmsProvider();
    for (const u of users) {
      const body = `${input.title}: ${input.body}`;
      const to = normalizePhone(u.phone || "");
      if (!to) {
        await SmsLogModel.create({ ownerId: input.ownerId, to: u.phone || "unknown", body, status: "FAILED", lastError: "Invalid phone number", sentBy: input.sentBy, relatedType: input.type });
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

/** Returns apartment IDs targeted by an announcement target definition. */
async function resolveTargetApartments(target: { type: string; ids: string[] }, viewer?: Viewer) {
  const scope = viewer ? ownerFilter(viewer) : {};
  if (target.type === "ALL") {
    const all = await ApartmentModel.find({ isArchived: { $ne: true }, ...scope }).select("_id").lean();
    return all.map((a: any) => String(a._id));
  }
  if (target.type === "APARTMENTS") {
    const units = await ApartmentModel.find({ _id: { $in: target.ids }, ...scope }).select("_id").lean();
    return units.map((a: any) => String(a._id));
  }
  if (target.type === "FLOOR") {
    const units = await ApartmentModel.find({ floorId: { $in: target.ids }, ...scope }).select("_id").lean();
    return units.map((a: any) => String(a._id));
  }
  if (target.type === "BUILDING") {
    const units = await ApartmentModel.find({ buildingId: { $in: target.ids }, ...scope }).select("_id").lean();
    return units.map((a: any) => String(a._id));
  }
  return [];
}

/** Publishes an announcement, creates in-app notifications for currently active targeted tenants. */
export async function createAnnouncement(actorId: string, input: any, viewer?: Viewer) {
  await connectDB();
  const publishAt = input.publishAt ? new Date(input.publishAt) : new Date();
  const ids = input.targetIds ? input.targetIds.split(",").map((s: string) => s.trim()).filter(Boolean) : [];
  // Admins post inside their own workspace; super-admin announcements are platform-wide.
  const ownerId = viewer && viewer.role !== "SUPER_ADMIN" ? viewer.sub : undefined;
  const announcement = await AnnouncementModel.create({
    ownerId,
    title: input.title,
    body: input.body,
    target: { type: input.targetType, ids },
    publishAt,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
    createdBy: actorId,
    sendSms: !!input.sendSms,
  });

  const apartmentIds = await resolveTargetApartments({ type: input.targetType, ids }, viewer);
  const activeTenancies = await TenancyModel.find({ status: "ACTIVE", apartmentId: { $in: apartmentIds }, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
  await notifyUsers({
    userIds: activeTenancies.map((t: any) => String(t.userId)),
    type: "ANNOUNCEMENT",
    title: input.title,
    body: input.body,
    link: "/portal/announcements",
    sentBy: actorId,
    sendSms: !!input.sendSms,
  });
  return announcement;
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

  return all.filter((a: any) => {
    if (a.publishAt < new Date(tenancy.startDate)) return false;
    if (a.target.type === "ALL") return true;
    return (a.target.ids || []).map(String).includes(String(tenancy.apartmentId));
  });
}

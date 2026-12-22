"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { announcementSchema, smsSchema } from "./schema";
import { createAnnouncement, markAllNotificationsRead, markNotificationRead, notifyUsers } from "./service";
import { connectDB } from "@/lib/db";
import { ownerFilter } from "@/lib/access";

function revalidateNotifications() {
  revalidatePath("/admin/notifications");
  revalidatePath("/portal/notifications");
  revalidatePath("/admin/dashboard");
  revalidatePath("/portal/dashboard");
}

export async function createAnnouncementAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = announcementSchema.parse({
      titleEn: formData.get("titleEn") || formData.get("title"),
      titleBn: formData.get("titleBn") || "",
      bodyEn: formData.get("bodyEn") || formData.get("body"),
      bodyBn: formData.get("bodyBn") || "",
      targetType: formData.get("targetType") || "ALL",
      targetIds: formData.get("targetIds") || "",
      publishAt: formData.get("publishAt") || "",
      expiresAt: formData.get("expiresAt") || "",
      sendSms: formData.get("sendSms") || "",
    });
    const result = await createAnnouncement(session.sub, data, session);
    revalidatePath("/admin/announcements");
    revalidatePath("/portal/announcements");
    return ok({ id: String(result._id) }, "Announcement published");
  } catch (err) {
    return actionError(err);
  }
}

export async function sendSmsAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = smsSchema.parse({
      scope: formData.get("scope"),
      phone: formData.get("phone") || "",
      targetId: formData.get("targetId") || "",
      body: formData.get("body"),
    });
    const { TenancyModel } = await import("@/modules/tenancies/model");
    const { UserModel } = await import("@/modules/auth/model");
    await connectDB();
    let userIds: string[] = [];
    if (data.scope === "SINGLE") {
      const user = await UserModel.findOne({ phone: data.phone }).lean();
      if (user) {
        const tenancy = await TenancyModel.findOne({ userId: user._id, ...ownerFilter(session) }).lean();
        if (tenancy) userIds = [String(user._id)];
      }
    } else {
      const query: Record<string, any> = { status: "ACTIVE", ...ownerFilter(session) };
      if (data.scope === "APARTMENT") query.apartmentId = data.targetId;
      if (data.scope === "FLOOR") {
        const { ApartmentModel } = await import("@/modules/properties/model");
        const ids = await ApartmentModel.find({ floorId: data.targetId, ...ownerFilter(session) }).select("_id").lean();
        query.apartmentId = { $in: ids.map((apartment: any) => apartment._id) };
      }
      if (data.scope === "BUILDING") {
        const { ApartmentModel } = await import("@/modules/properties/model");
        const ids = await ApartmentModel.find({ buildingId: data.targetId, ...ownerFilter(session) }).select("_id").lean();
        query.apartmentId = { $in: ids.map((apartment: any) => apartment._id) };
      }
      const tenancies = await TenancyModel.find(query).lean();
      userIds = tenancies.map((tenancy: any) => String(tenancy.userId));
    }
    await notifyUsers({ userIds, ownerId: session.sub, type: "SMS", title: "Message", body: data.body, sentBy: session.sub, channel: "SMS", sendSms: true });
    revalidatePath("/admin/messages");
    return ok({ recipients: userIds.length }, `SMS queued for ${userIds.length} recipient(s)`);
  } catch (err) {
    return actionError(err);
  }
}

export async function markNotificationReadAction(formData: FormData) {
  const session = await getCurrentUser();
  if (!session) return;
  await markNotificationRead(session.sub, String(formData.get("id")));
  revalidateNotifications();
}

export async function markAllReadAction() {
  const session = await getCurrentUser();
  if (!session) return;
  await markAllNotificationsRead(session.sub);
  revalidateNotifications();
}

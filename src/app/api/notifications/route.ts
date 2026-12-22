import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/current-user";
import {
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
  safeNotificationLink,
} from "@/modules/notifications/service";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ id: z.string().optional(), all: z.boolean().optional() });

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = Math.min(Number(request.nextUrl.searchParams.get("limit") || 20), 50);
  const skip = Math.max(0, Number(request.nextUrl.searchParams.get("skip") || 0));
  const unreadOnly = request.nextUrl.searchParams.get("unread") === "1";
  const { items, unread } = await listNotificationsForUser(user, { limit, skip, unreadOnly });
  return NextResponse.json({
    unread,
    items: items.map((item: any) => ({
      id: String(item._id),
      type: item.type,
      title: item.title,
      body: item.body,
      titleKey: item.titleKey,
      bodyKey: item.bodyKey,
      params: item.params,
      link: safeNotificationLink(item.link, user.role),
      isRead: !!item.isRead,
      createdAt: item.createdAt,
    })),
  });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  if (parsed.data.all) {
    const updated = await markAllNotificationsRead(user.sub);
    return NextResponse.json({ ok: true, updated });
  }
  if (!parsed.data.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  const updated = await markNotificationRead(user.sub, parsed.data.id);
  return NextResponse.json({ ok: !!updated });
}

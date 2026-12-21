export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getCurrentUser } from "@/lib/current-user";
import { retryDueSms } from "@/modules/sms/service";

async function isAuthorized(request: Request) {
  const auth = request.headers.get("authorization");
  if (env.CRON_SECRET) return auth === `Bearer ${env.CRON_SECRET}`;
  if (process.env.NODE_ENV === "production") return false; // fail closed: no secret in production
  // No cron secret configured (local dev): allow an admin session instead.
  const session = await getCurrentUser();
  return Boolean(session && ["ADMIN", "SUPER_ADMIN"].includes(session.role));
}

/**
 * Retries due SMS, and resets rows stuck in SENDING (crashed worker).
 * Protect with: Authorization: Bearer <CRON_SECRET>
 */
async function handle(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await retryDueSms();
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { generateMonthlyInvoices, runBillingMaintenance } from "@/modules/billing/cron";
import { publishScheduledAnnouncements } from "@/modules/notifications/service";
import { getCurrentUser } from "@/lib/current-user";

/**
 * Cron: generate monthly invoices.
 * Auth: Authorization: Bearer <CRON_SECRET> in production. In development an
 * admin session is accepted when no CRON_SECRET is configured.
 */
async function handle(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  const bearerOk = Boolean(cronSecret && auth === `Bearer ${cronSecret}`);

  if (!bearerOk) {
    if (!cronSecret && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
    }
    const session = await getCurrentUser();
    if (!session || !["ADMIN", "SUPER_ADMIN"].includes(session.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const count = await generateMonthlyInvoices();
  const maintenance = await runBillingMaintenance();
  const announcements = await publishScheduledAnnouncements();
  return NextResponse.json({ ok: true, created: count, maintenance, announcements });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

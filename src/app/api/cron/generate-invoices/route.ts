export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { generateMonthlyInvoices } from "@/modules/billing/actions";
import { getSession } from "@/lib/session";


export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && auth !== `Bearer ${cronSecret}`) {
    const session = await getSession();
    if (!session || !["ADMIN", "SUPER_ADMIN"].includes(session.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }
  const count = await generateMonthlyInvoices();
  return NextResponse.json({ ok: true, created: count });
}

export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { AppError } from "@/lib/errors";
import { revealTenantPassword } from "@/modules/tenancies/service";

/**
 * Admin-only reveal of a tenant's current password (decrypted server-side).
 * Audited on every call; the password is never logged or cached.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const { id } = await ctx.params;
    const body = (await request.json().catch(() => ({}))) as { intent?: unknown };
    const intent = body.intent === "copy" ? "copy" : "view";
    const result = await revealTenantPassword(session.sub, id, intent, session);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status, headers: { "Cache-Control": "no-store" } });
    }
    console.error("[tenant-password] reveal failed", err);
    return NextResponse.json({ error: "Could not fetch the password" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

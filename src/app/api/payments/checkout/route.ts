import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { requireTenant } from "@/lib/rbac";
import { getFreshSessionPayload } from "@/modules/auth/service";
import { getPaymentGateway } from "@/integrations/payment";
import { assertSameOrigin } from "@/lib/csrf";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  if (!rateLimit(clientKey(request, "checkout"), 10, 60 * 1000).allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  try {
    assertSameOrigin(request);
  } catch {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "TENANT") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  requireTenant(session);
  const fresh = await getFreshSessionPayload(session.sub);
  if (!fresh) return NextResponse.json({ error: "Access revoked" }, { status: 403 });
  const body = await request.json().catch(() => null) as { amount?: number; invoiceId?: string } | null;
  if (!body?.amount || body.amount <= 0) return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
  const gateway = getPaymentGateway();
  const result = await gateway.createPayment({
    amount: Math.round(body.amount * 100),
    currency: "BDT",
    tenancyId: session.tenancyId,
    invoiceId: body.invoiceId,
    customerPhone: session.phone,
    callbackUrl: `${process.env.APP_URL || "http://localhost:3000"}/api/webhooks/payment`,
    returnUrl: `${process.env.APP_URL || "http://localhost:3000"}/portal/payments`,
  });
  return NextResponse.json({ ok: true, ...result });
}

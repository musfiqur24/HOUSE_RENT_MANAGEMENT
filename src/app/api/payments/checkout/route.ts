import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { requireTenant } from "@/lib/rbac";
import { getPaymentGateway, isMockGatewayDisabledInProduction } from "@/integrations/payment";
import { assertSameOrigin } from "@/lib/csrf";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { connectDB } from "@/lib/db";
import { InvoiceModel } from "@/modules/billing/model";

export async function POST(request: NextRequest) {
  if (isMockGatewayDisabledInProduction()) {
    return NextResponse.json({ error: "Online payments are not available" }, { status: 503 });
  }
  if (!rateLimit(clientKey(request, "checkout"), 10, 60 * 1000).allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  try {
    assertSameOrigin(request);
  } catch {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const session = await getCurrentUser();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "TENANT") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  requireTenant(session);
  const body = await request.json().catch(() => null) as { amount?: number; invoiceId?: string } | null;
  if (!body?.amount || body.amount <= 0) return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
  if (body.invoiceId) {
    // A tenant may only reference an invoice that belongs to their own tenancy.
    await connectDB();
    const invoice = await InvoiceModel.findOne({ _id: body.invoiceId, tenancyId: session.tenancyId }).lean();
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  const gateway = getPaymentGateway();
  const result = await gateway.createPayment({
    amount: Math.round(body.amount * 100),
    currency: "BDT",
    tenancyId: session.tenancyId,
    invoiceId: body.invoiceId,
    customerPhone: session.phone,
    callbackUrl: `${process.env.APP_URL || "http://localhost:5173"}/api/webhooks/payment`,
    returnUrl: `${process.env.APP_URL || "http://localhost:5173"}/portal/payments`,
  });
  return NextResponse.json({ ok: true, ...result });
}

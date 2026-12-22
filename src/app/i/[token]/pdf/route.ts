import { NextRequest, NextResponse } from "next/server";
import { getPublicInvoiceDocument, resolveInvoiceAccessLink } from "@/modules/payments/service";
import { getSettings } from "@/modules/settings/service";
import { generateReceiptPdf } from "@/lib/pdf";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  if (!rateLimit(clientKey(request, "public-invoice-pdf"), 10, 60_000).allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const { token } = await ctx.params;
  const link = await resolveInvoiceAccessLink(token);
  if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const document = await getPublicInvoiceDocument(link);
  if (!document) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const requested = request.nextUrl.searchParams.get("lang");
  const locale = requested === "bn" || requested === "en" ? requested : document.tenantLocale;
  const settings: any = await getSettings();
  const pdf = await generateReceiptPdf(document.payment, {
    orgName: settings?.orgName || "Home Rental",
    tenantName: document.tenantName,
    unit: document.unit,
    currency: settings?.currency || "BDT",
    locale,
    credit: document.payment.creditAmount || 0,
    allocations: (document.payment.receiptSnapshot?.allocations || []).map((allocation: any) => ({ period: allocation.period, amount: allocation.amount })),
  });
  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="receipt-${document.payment.receiptNo || "invoice"}.pdf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

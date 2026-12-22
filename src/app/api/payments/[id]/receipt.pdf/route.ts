import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";
import { generateReceiptPdf } from "@/lib/pdf";
import { requireAdmin } from "@/lib/rbac";
import { getPayment } from "@/modules/payments/repository";
import { connectDB } from "@/lib/db";
import { ApartmentModel } from "@/modules/properties/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { getSettings } from "@/modules/settings/service";
import { getPaymentSmsStatus } from "@/modules/sms/service";
import { getLocale } from "next-intl/server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const { id } = await ctx.params;
    // Admins only get their own workspace's payments; tenants are checked below.
    const payment: any = await getPayment(id, user.role === "TENANT" ? undefined : user);
    if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
    if (user.role === "TENANT" && String(payment.tenancyId) !== user.tenancyId) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    if (user.role !== "TENANT") requireAdmin(user);

    await connectDB();
    const [tenancy, apartment, settings, smsStatus, locale] = await Promise.all([
      TenancyModel.findById(payment.tenancyId).lean(),
      ApartmentModel.findById(payment.apartmentId).lean(),
      getSettings(),
      getPaymentSmsStatus(String(payment._id)),
      getLocale(),
    ]);
    const profile = tenancy ? await TenantProfileModel.findById(tenancy.tenantProfileId).lean() : null;
    const pdf = await generateReceiptPdf(payment, {
      orgName: (settings as any)?.orgName || "Home Rental",
      currency: (settings as any)?.currency || "BDT",
      tenantName: profile?.fullName || user.name,
      unit: apartment?.unitCode || "—",
      smsStatus,
      locale,
    });
    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${payment.receiptNo || "receipt"}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return new Response(JSON.stringify({ error: err.message }), { status: err.status });
    }
    console.error("[payment-receipt-pdf] failed", err);
    return new Response(JSON.stringify({ error: "Failed to generate receipt" }), { status: 500 });
  }
}

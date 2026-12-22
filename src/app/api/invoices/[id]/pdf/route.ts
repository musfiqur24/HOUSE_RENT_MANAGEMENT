import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";
import { generateInvoicePdf } from "@/lib/pdf";
import { requireAdmin } from "@/lib/rbac";
import { getInvoice } from "@/modules/billing/repository";
import { connectDB } from "@/lib/db";
import { ApartmentModel } from "@/modules/properties/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { getSettings } from "@/modules/settings/service";
import { getLocale } from "next-intl/server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const { id } = await ctx.params;
    // Admins only get their own workspace's invoices; tenants are checked below.
    const invoice: any = await getInvoice(id, user.role === "TENANT" ? undefined : user);
    if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");

    if (user.role === "TENANT" && String(invoice.tenancyId) !== user.tenancyId) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    if (user.role !== "TENANT") requireAdmin(user);

    await connectDB();
    const [tenancy, apartment, settings, locale] = await Promise.all([
      TenancyModel.findById(invoice.tenancyId).lean(),
      ApartmentModel.findById(invoice.apartmentId).lean(),
      getSettings(),
      getLocale(),
    ]);
    const profile = tenancy ? await TenantProfileModel.findById(tenancy.tenantProfileId).lean() : null;
    const pdf = await generateInvoicePdf(invoice, {
      orgName: (settings as any)?.orgName || "Home Rental",
      currency: (settings as any)?.currency || "BDT",
      tenantName: profile?.fullName || user.name,
      unit: apartment?.unitCode || "—",
      locale,
    });
    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="invoice-${invoice.period}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return new Response(JSON.stringify({ error: err.message }), { status: err.status });
    }
    console.error("[invoice-pdf] failed", err);
    return new Response(JSON.stringify({ error: "Failed to generate PDF" }), { status: 500 });
  }
}

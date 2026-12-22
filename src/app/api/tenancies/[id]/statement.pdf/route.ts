import { NextRequest } from "next/server";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";
import { generateStatementPdf } from "@/lib/pdf";
import { getTenancyStatement } from "@/modules/payments/service";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { getSettings } from "@/modules/settings/service";
import { writeAudit } from "@/modules/audit/service";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const filterSchema = z.object({
  type: z.enum(["INVOICE", "PAYMENT", "ADJUSTMENT", "CREDIT_APPLIED", "REVERSAL"]).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    if (!rateLimit(clientKey(request, `statement:${user.sub}`), 10, 60_000).allowed) {
      throw new AppError("Too many requests", 429, "RATE_LIMITED");
    }
    const { id } = await ctx.params;
    const parsed = filterSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) throw new AppError("Invalid filters", 400, "BAD_REQUEST");
    const { type, from, to } = parsed.data;

    const statement = await getTenancyStatement(id, user, {
      type,
      from: from ? new Date(`${from}T00:00:00`) : undefined,
      to: to ? new Date(`${to}T23:59:59`) : undefined,
    });
    const tenancy: any = await TenancyModel.findById(id).lean();
    if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
    const [profile, apartment, settings, locale] = await Promise.all([
      TenantProfileModel.findById(tenancy.tenantProfileId).lean(),
      ApartmentModel.findById(tenancy.apartmentId).lean(),
      getSettings(),
      getLocale(),
    ]);

    const pdf = await generateStatementPdf(statement, {
      orgName: (settings as any)?.orgName || "Home Rental",
      currency: (settings as any)?.currency || "BDT",
      tenantName: (profile as any)?.fullName || user.name,
      unit: (apartment as any)?.unitCode || "—",
      locale,
      generatedBy: user.name,
      filters: [
        ...(type ? [{ label: "Type", value: type }] : []),
        ...(from ? [{ label: "From", value: from }] : []),
        ...(to ? [{ label: "To", value: to }] : []),
      ],
    });

    await writeAudit({
      ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
      actorId: user.sub,
      action: user.role === "TENANT" ? "statement.self_export" : "statement.export",
      entityType: "Tenancy",
      entityId: id,
      after: { format: "pdf", type, from, to },
    });

    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="statement-${id.slice(-6)}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return new Response(JSON.stringify({ error: err.message }), { status: err.status });
    console.error("[statement-pdf] failed", err);
    return new Response(JSON.stringify({ error: "Failed to generate statement" }), { status: 500 });
  }
}

import { AppError } from "@/lib/errors";
import { generateInvoicePdf, generateStatementPdf } from "@/lib/pdf";
import { getSettings } from "@/modules/settings/service";
import { InvoiceModel } from "@/modules/billing/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { getTenancyStatement } from "@/modules/payments/service";
import type { MobileViewer } from "@/modules/mobile-auth/service";

export function pdfResponse(buffer: Buffer, filename: string) {
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

async function tenantDocumentContext(viewer: MobileViewer) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const tenancy: any = await TenancyModel.findOne({ _id: viewer.tenancyId, userId: viewer.sub }).lean();
  if (!tenancy) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const [profile, apartment, settings] = await Promise.all([
    TenantProfileModel.findById(tenancy.tenantProfileId).lean(),
    ApartmentModel.findById(tenancy.apartmentId).lean(),
    getSettings(),
  ]);
  return {
    tenancy,
    orgName: (settings as any)?.orgName || "Home Rental",
    currency: (settings as any)?.currency || "BDT",
    tenantName: (profile as any)?.fullName || viewer.name,
    unit: (apartment as any)?.unitCode || "—",
  };
}

export async function tenantInvoicePdf(viewer: MobileViewer, invoiceId: string) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const invoice: any = await InvoiceModel.findOne({ _id: invoiceId, tenancyId: viewer.tenancyId }).lean();
  if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  const context = await tenantDocumentContext(viewer);
  const pdf = await generateInvoicePdf(invoice, {
    orgName: context.orgName,
    currency: context.currency,
    tenantName: context.tenantName,
    unit: context.unit,
    locale: viewer.locale,
  });
  return pdfResponse(pdf, `invoice-${invoice.period}.pdf`);
}

export async function tenantStatementPdf(
  viewer: MobileViewer,
  filters: { type?: any; from?: string; to?: string }
) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const context = await tenantDocumentContext(viewer);
  const statement = await getTenancyStatement(viewer.tenancyId, viewer, {
    type: filters.type,
    from: filters.from ? new Date(`${filters.from}T00:00:00`) : undefined,
    to: filters.to ? new Date(`${filters.to}T23:59:59`) : undefined,
  });
  const pdf = await generateStatementPdf(statement, {
    orgName: context.orgName,
    currency: context.currency,
    tenantName: context.tenantName,
    unit: context.unit,
    locale: viewer.locale,
    generatedBy: viewer.name,
    filters: [
      ...(filters.type ? [{ label: "Type", value: filters.type }] : []),
      ...(filters.from ? [{ label: "From", value: filters.from }] : []),
      ...(filters.to ? [{ label: "To", value: filters.to }] : []),
    ],
  });
  return pdfResponse(pdf, `statement-${viewer.tenancyId.slice(-6)}.pdf`);
}

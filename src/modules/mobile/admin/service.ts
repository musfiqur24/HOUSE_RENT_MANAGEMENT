import { Types } from "mongoose";
import { AppError } from "@/lib/errors";
import { ownerFilter } from "@/lib/access";
import { connectDB } from "@/lib/db";
import { isObjectId } from "@/lib/utils";
import { toMinor } from "@/lib/money";
import { getSettings } from "@/modules/settings/service";
import { PaymentModel, InvoiceModel } from "@/modules/billing/model";
import { PaymentAllocationModel } from "@/modules/payments/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel, BuildingModel, FloorModel } from "@/modules/properties/model";
import { getDashboardData } from "@/modules/dashboard/service";
import { getTenancyStatement, recordPayment, approveClaim, rejectClaim } from "@/modules/payments/service";
import { createAnnouncement, listNotificationsForUser } from "@/modules/notifications/service";
import { AnnouncementModel } from "@/modules/notifications/model";
import { runReport } from "@/modules/reports/service";
import { reportQuerySchema, type ReportId } from "@/modules/reports/schema";
import { REPORTS } from "@/modules/reports/definitions";import { buildFilterMeta, displayReportCell, reportSummaryMeta } from "@/modules/reports/format";
import { getReportFilterOptions } from "@/modules/reports/service";
import { generateReportPdf } from "@/lib/pdf";
import { pdfTranslator } from "@/i18n/messages";
import { localizeNotification } from "@/modules/mobile/i18n";
import type { MobileViewer } from "@/modules/mobile-auth/service";
import {
  adminAnnouncementSchema,
  adminApproveSchema,
  adminListQuerySchema,
  adminPaymentQuerySchema,
  adminRecordPaymentSchema,
  adminRejectSchema,
} from "./schema";

const pageMeta = (page: number, pageSize: number, total: number) => ({
  page,
  pageSize,
  total,
  totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listAdminMobileBuildings(viewer: MobileViewer) {
  await connectDB();
  const items = await BuildingModel.find({ isArchived: { $ne: true }, ...ownerFilter(viewer) }).select("name").sort({ name: 1 }).limit(500).lean();
  return items.map((building: any) => ({ id: String(building._id), name: building.name }));
}

/** Report registry localized for the mobile admin UI. */
export async function listAdminMobileReportDefinitions(viewer: MobileViewer) {
  const t = pdfTranslator(viewer.locale);
  return Object.values(REPORTS).map((report) => ({
    id: report.id,
    title: t(report.titleKey),
    description: t(report.descriptionKey),
    filters: report.filters,
    landscape: !!report.landscape,
    requires: report.requires || [],
  }));
}

export async function getAdminMobileDashboard(viewer: MobileViewer, query: { buildingId?: string; from?: string; to?: string }) {
  return getDashboardData(query, viewer, viewer.locale);
}

export async function listAdminMobilePayments(viewer: MobileViewer, query: unknown) {
  const data = adminPaymentQuerySchema.parse(query);
  const match: Record<string, any> = { ...ownerFilter(viewer) };
  if (data.status) match.status = data.status;
  if (data.tenancyId) match.tenancyId = new Types.ObjectId(data.tenancyId);
  const [items, total] = await Promise.all([
    PaymentModel.find(match).sort({ paidAt: -1 }).skip((data.page - 1) * data.pageSize).limit(data.pageSize).lean(),
    PaymentModel.countDocuments(match),
  ]);
  const tenancies = await TenancyModel.find({ _id: { $in: (items as any[]).map((item) => item.tenancyId) } }).lean();
  const profiles = await TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.tenantProfileId) } }).select("fullName phone").lean();
  const apartments = await ApartmentModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.apartmentId) } }).select("unitCode").lean();
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile]));
  const unitById = new Map(apartments.map((apartment: any) => [String(apartment._id), apartment.unitCode]));
  const tenancyById = new Map(tenancies.map((tenancy: any) => [String(tenancy._id), tenancy]));
  return {
    items: (items as any[]).map((payment) => {
      const tenancy: any = tenancyById.get(String(payment.tenancyId));
      const profile: any = tenancy ? profileById.get(String(tenancy.tenantProfileId)) : null;
      return {
        id: String(payment._id),
        tenancyId: String(payment.tenancyId),
        tenant: profile?.fullName || "Tenant",
        phone: profile?.phone || "",
        unit: tenancy ? unitById.get(String(tenancy.apartmentId)) || "" : "",
        amount: payment.amount,
        method: payment.method,
        status: payment.status,
        receiptNo: payment.receiptNo,
        reference: payment.reference,
        paidAt: payment.paidAt,
        source: payment.source,
        proofUrl: payment.proofUrl,
        creditAmount: payment.creditAmount || 0,
      };
    }),
    meta: pageMeta(data.page, data.pageSize, total),
  };
}

export async function getAdminMobilePayment(viewer: MobileViewer, id: string) {
  await connectDB();
  const payment: any = await PaymentModel.findOne({ _id: id, ...ownerFilter(viewer) }).lean();
  if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
  const tenancy: any = await TenancyModel.findById(payment.tenancyId).lean();
  const [profile, apartment, allocations, openInvoices] = await Promise.all([
    tenancy ? TenantProfileModel.findById(tenancy.tenantProfileId).lean() : null,
    tenancy ? ApartmentModel.findById(tenancy.apartmentId).lean() : null,
    PaymentAllocationModel.find({ paymentId: payment._id, reversedAt: { $exists: false } }).lean(),
    InvoiceModel.find({ tenancyId: payment.tenancyId, balance: { $gt: 0 }, status: { $in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } }).sort({ dueDate: 1, period: 1 }).lean(),
  ]);
  const invoices = await InvoiceModel.find({ _id: { $in: allocations.map((allocation: any) => allocation.invoiceId) } }).select("period invoiceNo status").lean();
  const invoiceById = new Map(invoices.map((invoice: any) => [String(invoice._id), invoice]));
  return {
    id: String(payment._id),
    tenancyId: String(payment.tenancyId),
    tenant: (profile as any)?.fullName || "Tenant",
    phone: (profile as any)?.phone || "",
    unit: (apartment as any)?.unitCode || "",
    amount: payment.amount,
    method: payment.method,
    status: payment.status,
    receiptNo: payment.receiptNo,
    reference: payment.reference,
    paidAt: payment.paidAt,
    source: payment.source,
    note: payment.note,
    proofUrl: payment.proofUrl,
    creditAmount: payment.creditAmount || 0,
    allocations: allocations.map((allocation: any) => ({
      id: String(allocation._id),
      invoiceId: String(allocation.invoiceId),
      period: (invoiceById.get(String(allocation.invoiceId)) as any)?.period || "",
      amount: allocation.amount,
      source: allocation.source,
    })),
    openInvoices: openInvoices.map((invoice: any) => ({
      id: String(invoice._id),
      period: invoice.period,
      dueDate: invoice.dueDate,
      balance: invoice.balance,
      total: invoice.total,
      paidAmount: invoice.paidAmount,
    })),
  };
}

export async function recordAdminMobilePayment(viewer: MobileViewer, input: unknown) {  const data = adminRecordPaymentSchema.parse(input);
  const payment: any = await recordPayment({
    tenancyId: data.tenancyId,
    amountMinor: toMinor(data.amount),
    method: data.method,
    reference: data.reference,
    paidAt: data.paidAt ? new Date(data.paidAt) : undefined,
    invoiceId: data.invoiceId,
    note: data.note,
    allocations: data.allocations?.map((allocation) => ({ invoiceId: allocation.invoiceId, amount: toMinor(allocation.amount) })),
    recordedBy: viewer.sub,
    source: "ADMIN",
    viewer,
  });
  return { id: String(payment._id), receiptNo: payment.receiptNo, creditAmount: payment.creditAmount || 0 };
}

export async function approveAdminMobilePayment(viewer: MobileViewer, id: string, input: unknown) {
  const data = adminApproveSchema.parse(input);
  const payment: any = await approveClaim(
    viewer.sub,
    id,
    viewer,
    data.allocations?.map((allocation) => ({ invoiceId: allocation.invoiceId, amount: toMinor(allocation.amount) }))
  );
  return { id: String(payment._id), status: payment.status, receiptNo: payment.receiptNo };
}

export async function rejectAdminMobilePayment(viewer: MobileViewer, id: string, input: unknown) {
  const data = adminRejectSchema.parse(input);
  const payment: any = await rejectClaim(viewer.sub, id, data.reason, viewer);
  return { id: String(payment._id), status: payment.status };
}

export async function listAdminMobileTenants(viewer: MobileViewer, query: unknown) {
  const data = adminListQuerySchema.parse(query);
  const match: Record<string, any> = { ...ownerFilter(viewer) };
  if (data.q) {
    const regex = new RegExp(escapeRegex(data.q), "i");
    const [profiles, units] = await Promise.all([
      TenantProfileModel.find({ fullName: regex }).select("_id").lean(),
      ApartmentModel.find({ unitCode: regex, ...ownerFilter(viewer) }).select("_id").lean(),
    ]);
    match.$or = [
      { tenantProfileId: { $in: profiles.map((profile: any) => profile._id) } },
      { apartmentId: { $in: units.map((unit: any) => unit._id) } },
    ];
  }
  if (data.buildingId) {
    const units = await ApartmentModel.find({ buildingId: data.buildingId, ...ownerFilter(viewer) }).select("_id").lean();
    match.apartmentId = { $in: units.map((unit: any) => unit._id) };
  }
  const [items, total] = await Promise.all([
    TenancyModel.find(match).sort({ startDate: -1 }).skip((data.page - 1) * data.pageSize).limit(data.pageSize).lean(),
    TenancyModel.countDocuments(match),
  ]);
  const [profiles, apartments] = await Promise.all([
    TenantProfileModel.find({ _id: { $in: (items as any[]).map((item) => item.tenantProfileId) } }).select("fullName phone").lean(),
    ApartmentModel.find({ _id: { $in: (items as any[]).map((item) => item.apartmentId) } }).select("unitCode buildingId").lean(),
  ]);
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile]));
  const unitById = new Map(apartments.map((apartment: any) => [String(apartment._id), apartment]));
  const buildingIds = apartments.map((apartment: any) => apartment.buildingId);
  const buildings = await BuildingModel.find({ _id: { $in: buildingIds } }).select("name").lean();
  const buildingById = new Map(buildings.map((building: any) => [String(building._id), building.name]));
  return {
    items: (items as any[]).map((tenancy) => {
      const profile: any = profileById.get(String(tenancy.tenantProfileId));
      const unit: any = unitById.get(String(tenancy.apartmentId));
      return {
        id: String(tenancy._id),
        tenant: profile?.fullName || "Tenant",
        phone: profile?.phone || "",
        unit: unit?.unitCode || "",
        building: unit ? buildingById.get(String(unit.buildingId)) || "" : "",
        status: tenancy.status,
        startDate: tenancy.startDate,
        leaseEndDate: tenancy.leaseEndDate,
        monthlyRent: tenancy.monthlyRent,
      };
    }),
    meta: pageMeta(data.page, data.pageSize, total),
  };
}

export async function getAdminMobileTenant(viewer: MobileViewer, id: string) {
  const tenancy: any = await TenancyModel.findOne({ _id: id, ...ownerFilter(viewer) }).lean();
  if (!tenancy) throw new AppError("Tenant not found", 404, "NOT_FOUND");
  const [profile, apartment, statement] = await Promise.all([
    TenantProfileModel.findById(tenancy.tenantProfileId).lean(),
    ApartmentModel.findById(tenancy.apartmentId).lean(),
    getTenancyStatement(id, viewer),
  ]);
  const building = apartment ? await BuildingModel.findById((apartment as any).buildingId).lean() : null;
  return {
    id,
    tenant: (profile as any)?.fullName || "Tenant",
    phone: (profile as any)?.phone || "",
    email: (profile as any)?.email || "",
    nationalIdLast4: (profile as any)?.nationalId ? String((profile as any).nationalId).slice(-4) : "",
    unit: (apartment as any)?.unitCode || "",
    building: (building as any)?.name || "",
    status: tenancy.status,
    startDate: tenancy.startDate,
    endDate: tenancy.endDate,
    leaseEndDate: tenancy.leaseEndDate,
    monthlyRent: tenancy.monthlyRent,
    deposit: tenancy.deposit,
    summary: statement.summary,
    months: statement.months,
    ledger: statement.ledger.slice(-100),
  };
}

export async function listAdminMobileApartments(viewer: MobileViewer, query: unknown) {
  const data = adminListQuerySchema.parse(query);
  const match: Record<string, any> = { isArchived: { $ne: true }, ...ownerFilter(viewer) };
  if (data.buildingId) match.buildingId = new Types.ObjectId(data.buildingId);
  if (data.q) match.unitCode = new RegExp(escapeRegex(data.q), "i");
  const [items, total] = await Promise.all([
    ApartmentModel.find(match).sort({ unitCode: 1 }).skip((data.page - 1) * data.pageSize).limit(data.pageSize).lean(),
    ApartmentModel.countDocuments(match),
  ]);
  const buildings = await BuildingModel.find({ _id: { $in: (items as any[]).map((item) => item.buildingId) } }).select("name").lean();
  const buildingById = new Map(buildings.map((building: any) => [String(building._id), building.name]));
  return {
    items: (items as any[]).map((apartment) => ({
      id: String(apartment._id),
      unitCode: apartment.unitCode,
      building: buildingById.get(String(apartment.buildingId)) || "",
      status: apartment.status,
      bedrooms: apartment.bedrooms,
      bathrooms: apartment.bathrooms,
      defaultRent: apartment.defaultRent,
    })),
    meta: pageMeta(data.page, data.pageSize, total),
  };
}

export async function getAdminMobileApartment(viewer: MobileViewer, id: string) {
  if (!isObjectId(id)) throw new AppError("Apartment not found", 404, "NOT_FOUND");
  const apartment: any = await ApartmentModel.findOne({ _id: id, ...ownerFilter(viewer) }).lean();
  if (!apartment) throw new AppError("Apartment not found", 404, "NOT_FOUND");
  const [building, floor, tenancies] = await Promise.all([
    isObjectId(String(apartment.buildingId)) ? BuildingModel.findById(apartment.buildingId).lean() : null,
    isObjectId(String(apartment.floorId)) ? FloorModel.findById(apartment.floorId).lean() : null,
    TenancyModel.find({ apartmentId: apartment._id }).sort({ startDate: -1 }).lean(),
  ]);
  const profiles = await TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.tenantProfileId) } }).select("fullName phone").lean();
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile]));
  const focus: any = tenancies.find((tenancy: any) => tenancy.status === "ACTIVE") || tenancies[0];
  let statement: Awaited<ReturnType<typeof getTenancyStatement>> | null = null;
  if (focus) {
    try {
      statement = await getTenancyStatement(String(focus._id), viewer);
    } catch (error) {
      console.error("[mobile] apartment statement failed for tenancy", String(focus._id), error);
    }
  }
  return {
    id,
    unitCode: apartment.unitCode,
    building: (building as any)?.name || "",
    floor: (floor as any)?.label || "",
    status: apartment.status,
    bedrooms: apartment.bedrooms,
    bathrooms: apartment.bathrooms,
    defaultRent: apartment.defaultRent,
    tenancies: (tenancies as any[]).map((tenancy) => ({
      id: String(tenancy._id),
      tenant: profileById.get(String(tenancy.tenantProfileId))?.fullName || "Tenant",
      status: tenancy.status,
      startDate: tenancy.startDate,
      endDate: tenancy.endDate,
      monthlyRent: tenancy.monthlyRent,
    })),
    focusTenancyId: focus ? String(focus._id) : null,
    summary: statement?.summary || null,
    months: statement?.months || [],
  };
}

export async function listAdminMobileAnnouncements(viewer: MobileViewer, query: unknown) {
  const data = adminListQuerySchema.parse(query);
  const match = { ...ownerFilter(viewer) };
  const [items, total] = await Promise.all([
    AnnouncementModel.find(match).sort({ createdAt: -1 }).skip((data.page - 1) * data.pageSize).limit(data.pageSize).lean(),
    AnnouncementModel.countDocuments(match),
  ]);
  return {
    items: (items as any[]).map((announcement) => ({
      id: String(announcement._id),
      titleEn: announcement.titleEn || announcement.title,
      titleBn: announcement.titleBn || announcement.title,
      bodyEn: announcement.bodyEn || announcement.body,
      bodyBn: announcement.bodyBn || announcement.body,
      target: announcement.target,
      publishAt: announcement.publishAt,
      expiresAt: announcement.expiresAt,
      sendSms: !!announcement.sendSms,
    })),
    meta: pageMeta(data.page, data.pageSize, total),
  };
}

export async function createAdminMobileAnnouncement(viewer: MobileViewer, input: unknown) {  const data = adminAnnouncementSchema.parse(input);
  const announcement: any = await createAnnouncement(
    viewer.sub,
    {
      titleEn: data.titleEn,
      titleBn: data.titleBn,
      bodyEn: data.bodyEn,
      bodyBn: data.bodyBn,
      targetType: data.targetType,
      targetIds: data.targetIds.join(","),
      publishAt: data.publishAt || "",
      expiresAt: data.expiresAt || "",
      sendSms: data.sendSms ? "yes" : "",
    },
    viewer
  );
  return { id: String(announcement._id), publishAt: announcement.publishAt };
}

export async function runAdminMobileReport(viewer: MobileViewer, type: string, rawQuery: Record<string, string>) {
  if (!(type in REPORTS)) throw new AppError("Unknown report", 404, "NOT_FOUND");
  const query = reportQuerySchema.parse({ ...rawQuery, report: type as ReportId });
  return runReport(query, viewer);
}

export async function adminMobileReportPdf(viewer: MobileViewer, type: string, rawQuery: Record<string, string>) {
  const result = await runAdminMobileReport(viewer, type, rawQuery);
  const [settings, options] = await Promise.all([getSettings(), getReportFilterOptions(viewer)]);
  const t = pdfTranslator(viewer.locale);
  const definition = result.definition;
  const columns = definition.columns;
  return generateReportPdf({
    orgName: (settings as any)?.orgName || "Home Rental",
    title: t(definition.titleKey),
    subtitle: t(definition.descriptionKey),
    locale: viewer.locale,
    generatedBy: viewer.name,
    generatedAt: new Date(),
    filters: buildFilterMeta(result.query, options, t),
    summary: reportSummaryMeta(result, viewer.locale, t),
    columns: columns.map((column) => ({ label: t(column.labelKey), align: column.align })),
    rows: result.rows.map((row) => columns.map((column) => displayReportCell(row[column.key], column, viewer.locale, t))),
    totals: result.totals
      ? columns.map((column, index) => (index === 0 ? t("reports.table.totals") : result.totals?.[column.key] != null ? displayReportCell(result.totals[column.key], column, viewer.locale, t) : ""))
      : undefined,
    landscape: definition.landscape,
    note: t("reports.exportAudit"),
  });
}

export async function listAdminMobileNotifications(viewer: MobileViewer, query: unknown) {
  const data = adminListQuerySchema.parse(query);
  const { items, unread, total } = await listNotificationsForUser(viewer, { limit: data.pageSize, skip: (data.page - 1) * data.pageSize });
  return { items: items.map((item: any) => localizeNotification(item, viewer.locale)), unread, meta: pageMeta(data.page, data.pageSize, total) };
}

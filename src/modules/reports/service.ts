import { AppError } from "@/lib/errors";
import { ownerFilter, type Viewer } from "@/lib/access";
import { TenancyModel } from "@/modules/tenancies/model";
import { REPORTS, type ReportDefinition } from "./definitions";
import { reportQuerySchema, type ReportId, type ReportQuery } from "./schema";
import * as repo from "./repository";

export type ReportResult = {
  definition: ReportDefinition;
  query: ReportQuery;
  rows: any[];
  totals: Record<string, any> | null;
  totalRows: number;
  page: number;
  pageSize: number;
};

const RUNNERS: Record<ReportId, (query: ReportQuery, scope: Record<string, unknown>) => Promise<repo.ReportRepoResult>> = {
  "building-rent": repo.buildingRentReport,
  "building-monthly": repo.buildingMonthlyReport,
  "building-yearly": repo.buildingYearlyReport,
  "admin-collection": repo.adminCollectionReport,
  "tenant-rent": repo.tenantRentReport,
  "tenant-monthly": repo.tenantMonthlyReport,
  "tenant-yearly": repo.tenantYearlyReport,
  "tenant-statement": repo.tenantStatementReport,
  "arrears-aging": repo.arrearsAgingReport,
  "payment-method": repo.paymentMethodReport,
  "daily-collection": repo.dailyCollectionReport,
  "apartment-history": repo.apartmentHistoryReport,
};

function monthIndex(period: string) {
  const [year, month] = period.split("-").map(Number);
  return year * 12 + month;
}

function validateRange(query: ReportQuery) {
  if (query.from && query.to) {
    if (query.from > query.to) throw new AppError("The start month is after the end month", 400, "BAD_RANGE");
    if (monthIndex(query.to) - monthIndex(query.from) > 60) {
      throw new AppError("Date range is limited to 60 months", 400, "RANGE_TOO_LARGE");
    }
  }
}

/**
 * Parses the shared ReportQuery, enforces RBAC/ownership, dispatches to the
 * registry and returns DB-computed totals. Tenants are always rejected.
 */
export async function runReport(
  input: unknown,
  viewer: Viewer,
  options: { forExport?: boolean } = {}
): Promise<ReportResult> {
  if (viewer.role === "TENANT") throw new AppError("Forbidden", 403, "FORBIDDEN");
  const query = reportQuerySchema.parse(input);
  validateRange(query);
  const definition = REPORTS[query.report];

  // Admins can only ever see their own workspace, whatever the URL says.
  if (viewer.role === "ADMIN") delete query.adminId;

  const scope: Record<string, unknown> = { ...ownerFilter(viewer) };
  if (viewer.role === "SUPER_ADMIN" && query.adminId) scope.ownerId = query.adminId;

  if (definition.requires?.includes("tenancyId") && !query.tenancyId) {
    if (!query.tenantProfileId) throw new AppError("Select a tenant for this report", 400, "TENANCY_REQUIRED");
    const tenancy: any = await TenancyModel.findOne({ tenantProfileId: query.tenantProfileId, ...scope }).sort({ startDate: -1 }).lean();
    if (!tenancy) throw new AppError("Tenant not found", 404, "NOT_FOUND");
    query.tenancyId = String(tenancy._id);
  }
  if (definition.requires?.includes("apartmentId") && !query.apartmentId) {
    throw new AppError("Select an apartment for this report", 400, "APARTMENT_REQUIRED");
  }

  if (options.forExport) query.pageSize = 5000;
  const result = await RUNNERS[query.report](query, scope);
  const totals = result.totals ? { ...result.totals } : null;
  if (totals && totals.billed != null && totals.rate == null) {
    totals.rate = Number(totals.billed) > 0 ? Math.round((Number(totals.collected || 0) / Number(totals.billed)) * 1000) / 10 : 0;
  }
  return {
    definition,
    query,
    rows: result.rows,
    totals,
    totalRows: result.totalRows,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export type ReportFilterOptions = {
  buildings: Array<{ id: string; name: string }>;
  floors: Array<{ id: string; name: string; buildingId: string }>;
  apartments: Array<{ id: string; label: string; buildingId: string; floorId: string }>;
  tenants: Array<{ id: string; tenancyId: string; name: string; unit: string }>;
  admins: Array<{ id: string; name: string }>;
};

/** Select options for the shared filter bar, always workspace-scoped. */
export async function getReportFilterOptions(viewer: Viewer): Promise<ReportFilterOptions> {
  const { connectDB } = await import("@/lib/db");
  const { BuildingModel, FloorModel, ApartmentModel } = await import("@/modules/properties/model");
  const { TenantProfileModel } = await import("@/modules/tenancies/model");
  const { UserModel } = await import("@/modules/auth/model");
  await connectDB();
  const scope = ownerFilter(viewer);
  const [buildings, floors, apartments, tenancies, admins] = await Promise.all([
    BuildingModel.find({ isArchived: { $ne: true }, ...scope }).select("name").sort({ name: 1 }).limit(500).lean(),
    FloorModel.find({ ...scope }).select("label buildingId").sort({ label: 1 }).limit(1000).lean(),
    ApartmentModel.find({ isArchived: { $ne: true }, ...scope }).select("unitCode buildingId floorId").sort({ unitCode: 1 }).limit(1000).lean(),
    TenancyModel.find({ ...scope }).select("tenantProfileId apartmentId startDate").sort({ startDate: -1 }).limit(1000).lean(),
    viewer.role === "SUPER_ADMIN" ? UserModel.find({ role: "ADMIN", isActive: true }).select("name").sort({ name: 1 }).lean() : Promise.resolve([]),
  ]);
  const profiles = await TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.tenantProfileId) } }).select("fullName").lean();
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile.fullName]));
  const apartmentById = new Map(apartments.map((apartment: any) => [String(apartment._id), apartment.unitCode]));
  return {
    buildings: buildings.map((building: any) => ({ id: String(building._id), name: building.name })),
    floors: floors.map((floor: any) => ({ id: String(floor._id), name: floor.label, buildingId: String(floor.buildingId) })),
    apartments: apartments.map((apartment: any) => ({
      id: String(apartment._id),
      label: apartment.unitCode,
      buildingId: String(apartment.buildingId),
      floorId: String(apartment.floorId),
    })),
    tenants: tenancies.map((tenancy: any) => ({
      id: String(tenancy.tenantProfileId),
      tenancyId: String(tenancy._id),
      name: profileById.get(String(tenancy.tenantProfileId)) || "Tenant",
      unit: apartmentById.get(String(tenancy.apartmentId)) || "",
    })),
    admins: admins.map((admin: any) => ({ id: String(admin._id), name: admin.name })),
  };
}

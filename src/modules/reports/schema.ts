import { z } from "zod";

export const REPORT_IDS = [
  "building-rent",
  "building-monthly",
  "building-yearly",
  "admin-collection",
  "tenant-rent",
  "tenant-monthly",
  "tenant-yearly",
  "tenant-statement",
  "arrears-aging",
  "payment-method",
  "daily-collection",
  "apartment-history",
] as const;

export type ReportId = (typeof REPORT_IDS)[number];

export const LEDGER_TYPES = ["INVOICE", "PAYMENT", "ADJUSTMENT", "CREDIT_APPLIED", "REVERSAL"] as const;
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "invalid id");
const month = z.string().regex(/^\d{4}-\d{2}$/, "use YYYY-MM");

/** One typed query shared by the report UI, CSV/PDF routes and tests. */
export const reportQuerySchema = z.object({
  report: z.enum(REPORT_IDS),
  buildingId: objectId.optional(),
  floorId: objectId.optional(),
  apartmentId: objectId.optional(),
  tenancyId: objectId.optional(),
  tenantProfileId: objectId.optional(),
  adminId: objectId.optional(),
  from: month.optional(),
  to: month.optional(),
  month: month.optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  status: z.enum(["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"]).optional(),
  groupBy: z.enum(["tenant", "building"]).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
  sort: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "invalid sort key").max(40).optional(),
  dir: z.enum(["asc", "desc"]).default("desc"),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;

export type ReportExportFormat = "csv" | "pdf";

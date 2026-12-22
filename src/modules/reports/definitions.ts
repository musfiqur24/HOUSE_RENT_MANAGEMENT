import type { ReportId } from "./schema";

export type ReportColumnKind = "text" | "money" | "percent" | "number" | "date" | "month";
export type ReportColumn = { key: string; labelKey: string; kind?: ReportColumnKind; align?: "left" | "right" };
export type ReportFilterKey = "building" | "floor" | "apartment" | "tenant" | "admin" | "range" | "month" | "year" | "status" | "groupBy";

export type ReportDefinition = {
  id: ReportId;
  titleKey: string;
  descriptionKey: string;
  filters: ReportFilterKey[];
  columns: ReportColumn[];
  landscape?: boolean;
  requires?: Array<"tenancyId" | "apartmentId">;
};

const col = (key: string, labelKey: string, kind: ReportColumnKind = "text", align: "left" | "right" = "left"): ReportColumn => ({ key, labelKey, kind, align });

/**
 * Registry: adding a report is one entry here plus one repository function.
 * Labels live in messages/{en,bn}.json under reports.definitions and reports.columns.
 */
export const REPORTS: Record<ReportId, ReportDefinition> = {
  "building-rent": {
    id: "building-rent",
    titleKey: "reports.definitions.building-rent.title",
    descriptionKey: "reports.definitions.building-rent.description",
    filters: ["building", "range"],
    columns: [
      col("building", "reports.columns.building"),
      col("units", "reports.columns.units", "number", "right"),
      col("occupied", "reports.columns.occupied", "number", "right"),
      col("vacant", "reports.columns.vacant", "number", "right"),
      col("billed", "reports.columns.billed", "money", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
      col("outstanding", "reports.columns.outstanding", "money", "right"),
      col("rate", "reports.columns.rate", "percent", "right"),
    ],
  },
  "building-monthly": {
    id: "building-monthly",
    titleKey: "reports.definitions.building-monthly.title",
    descriptionKey: "reports.definitions.building-monthly.description",
    filters: ["building", "range"],
    columns: [
      col("period", "reports.columns.period", "month"),
      col("billed", "reports.columns.billed", "money", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
      col("outstanding", "reports.columns.outstanding", "money", "right"),
      col("rate", "reports.columns.rate", "percent", "right"),
    ],
  },
  "building-yearly": {
    id: "building-yearly",
    titleKey: "reports.definitions.building-yearly.title",
    descriptionKey: "reports.definitions.building-yearly.description",
    filters: ["building", "range"],
    columns: [
      col("period", "reports.columns.period"),
      col("billed", "reports.columns.billed", "money", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
      col("outstanding", "reports.columns.outstanding", "money", "right"),
      col("rate", "reports.columns.rate", "percent", "right"),
    ],
  },
  "admin-collection": {
    id: "admin-collection",
    titleKey: "reports.definitions.admin-collection.title",
    descriptionKey: "reports.definitions.admin-collection.description",
    filters: ["admin", "range"],
    columns: [
      col("admin", "reports.columns.admin"),
      col("count", "reports.columns.payments", "number", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
      col("cash", "reports.columns.cash", "money", "right"),
      col("bank", "reports.columns.bank", "money", "right"),
      col("wallet", "reports.columns.wallet", "money", "right"),
      col("online", "reports.columns.online", "money", "right"),
    ],
  },
  "tenant-rent": {
    id: "tenant-rent",
    titleKey: "reports.definitions.tenant-rent.title",
    descriptionKey: "reports.definitions.tenant-rent.description",
    filters: ["building", "tenant", "range"],
    columns: [
      col("tenant", "reports.columns.tenant"),
      col("unit", "reports.columns.unit"),
      col("billed", "reports.columns.billed", "money", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
      col("outstanding", "reports.columns.outstanding", "money", "right"),
      col("credit", "reports.columns.credit", "money", "right"),
      col("lastPayment", "reports.columns.lastPayment", "date"),
      col("monthsOverdue", "reports.columns.monthsOverdue", "number", "right"),
    ],
  },
  "tenant-monthly": {
    id: "tenant-monthly",
    titleKey: "reports.definitions.tenant-monthly.title",
    descriptionKey: "reports.definitions.tenant-monthly.description",
    filters: ["tenant", "building", "range"],
    requires: ["tenancyId"],
    columns: [
      col("period", "reports.columns.period", "month"),
      col("billed", "reports.columns.billed", "money", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
      col("outstanding", "reports.columns.outstanding", "money", "right"),
      col("invoices", "reports.columns.invoice", "number", "right"),
    ],
  },
  "tenant-yearly": {
    id: "tenant-yearly",
    titleKey: "reports.definitions.tenant-yearly.title",
    descriptionKey: "reports.definitions.tenant-yearly.description",
    filters: ["tenant", "building", "range"],
    requires: ["tenancyId"],
    columns: [
      col("period", "reports.columns.period"),
      col("billed", "reports.columns.billed", "money", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
      col("outstanding", "reports.columns.outstanding", "money", "right"),
    ],
  },
  "tenant-statement": {
    id: "tenant-statement",
    titleKey: "reports.definitions.tenant-statement.title",
    descriptionKey: "reports.definitions.tenant-statement.description",
    filters: ["tenant", "range"],
    requires: ["tenancyId"],
    landscape: true,
    columns: [
      col("date", "reports.columns.date", "date"),
      col("type", "reports.columns.type"),
      col("note", "reports.columns.note"),
      col("debit", "reports.columns.debit", "money", "right"),
      col("credit", "reports.columns.creditCol", "money", "right"),
      col("balance", "reports.columns.balance", "money", "right"),
    ],
  },
  "arrears-aging": {
    id: "arrears-aging",
    titleKey: "reports.definitions.arrears-aging.title",
    descriptionKey: "reports.definitions.arrears-aging.description",
    filters: ["building", "groupBy"],
    landscape: true,
    columns: [
      col("name", "reports.columns.tenant"),
      col("building", "reports.columns.building"),
      col("outstanding", "reports.columns.outstanding", "money", "right"),
      col("bucket0", "reports.columns.bucket0", "money", "right"),
      col("bucket31", "reports.columns.bucket31", "money", "right"),
      col("bucket61", "reports.columns.bucket61", "money", "right"),
      col("monthsOverdue", "reports.columns.monthsOverdue", "number", "right"),
    ],
  },
  "payment-method": {
    id: "payment-method",
    titleKey: "reports.definitions.payment-method.title",
    descriptionKey: "reports.definitions.payment-method.description",
    filters: ["building", "range"],
    columns: [
      col("method", "reports.columns.method"),
      col("count", "reports.columns.count", "number", "right"),
      col("collected", "reports.columns.collected", "money", "right"),
    ],
  },
  "daily-collection": {
    id: "daily-collection",
    titleKey: "reports.definitions.daily-collection.title",
    descriptionKey: "reports.definitions.daily-collection.description",
    filters: ["building", "range"],
    landscape: true,
    columns: [
      col("date", "reports.columns.date", "date"),
      col("cash", "reports.columns.cash", "money", "right"),
      col("bank", "reports.columns.bank", "money", "right"),
      col("wallet", "reports.columns.wallet", "money", "right"),
      col("online", "reports.columns.online", "money", "right"),
      col("total", "reports.columns.total", "money", "right"),
      col("count", "reports.columns.payments", "number", "right"),
    ],
  },
  "apartment-history": {
    id: "apartment-history",
    titleKey: "reports.definitions.apartment-history.title",
    descriptionKey: "reports.definitions.apartment-history.description",
    filters: ["apartment"],
    requires: ["apartmentId"],
    landscape: true,
    columns: [
      col("date", "reports.columns.date", "date"),
      col("type", "reports.columns.type"),
      col("tenant", "reports.columns.tenant"),
      col("description", "reports.columns.note"),
      col("amount", "reports.columns.total", "money", "right"),
    ],
  },
};

export const REPORT_LIST = Object.values(REPORTS);

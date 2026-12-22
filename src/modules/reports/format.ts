import type { ReportColumn } from "./definitions";
import type { ReportQuery } from "./schema";
import type { ReportResult } from "./service";
import { formatDateLocalized, formatMoneyLocalized, formatMonthLabel, formatNumberLocalized } from "@/lib/format";
import type { ReportFilterOptions } from "./service";

type Translator = (key: string, params?: Record<string, string | number>) => string;

/** Human-readable cell used by the on-screen table and PDF. */
export function displayReportCell(value: any, column: ReportColumn, locale: string, t: Translator): string {
  if (value === null || value === undefined || value === "") return "—";
  switch (column.kind) {
    case "money":
      return formatMoneyLocalized(Number(value), locale);
    case "percent":
      return `${formatNumberLocalized(Number(value), locale)}%`;
    case "date":
      return formatDateLocalized(value, locale);
    case "month":
      return /^\d{4}-\d{2}$/.test(String(value)) ? formatMonthLabel(String(value), locale) : String(value);
    case "number":
      return formatNumberLocalized(Number(value), locale);
    default:
      if (column.key === "type") {
        if (value === "TENANCY") return t("tenants.tenancy");
        return t(`payments.ledger.types.${value}`);
      }
      if (column.key === "method") return t(`methods.${value}`);
      if (column.key === "status") return t(`status.${value}`);
      return String(value);
  }
}

/** Machine-friendly CSV cell: money in major units, ISO dates, raw enums. */
export function csvReportCell(value: any, column: ReportColumn): string {
  if (value === null || value === undefined) return "";
  if (column.kind === "money") return (Number(value) / 100).toFixed(2);
  if (column.kind === "date") return value instanceof Date ? value.toISOString() : String(value);
  return String(value);
}

function csvEscape(value: string) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildReportCsv(result: ReportResult, t: Translator): string {
  const columns = result.definition.columns;
  const lines: string[][] = [columns.map((column) => t(column.labelKey))];
  for (const row of result.rows) lines.push(columns.map((column) => csvReportCell(row[column.key], column)));
  if (result.totals) {
    lines.push(columns.map((column, index) => (index === 0 ? t("reports.table.totals") : csvReportCell(result.totals?.[column.key], column))));
  }
  return lines.map((line) => line.map(csvEscape).join(",")).join("\r\n");
}

export function reportSummaryMeta(result: ReportResult, locale: string, t: Translator) {
  const totals = result.totals;
  if (!totals) return [];
  return result.definition.columns
    .filter((column) => column.kind === "money" || column.kind === "percent")
    .filter((column) => totals[column.key] != null)
    .slice(0, 4)
    .map((column) => ({
      label: t(column.labelKey),
      value: column.kind === "money" ? formatMoneyLocalized(Number(totals[column.key]), locale) : `${totals[column.key]}%`,
    }));
}

/** "Active filters" line shown above every report and embedded in PDFs. */
export function buildFilterMeta(query: ReportQuery, options: ReportFilterOptions, t: Translator) {
  const entries: Array<{ label: string; value: string }> = [];
  const building = options.buildings.find((item) => item.id === query.buildingId);
  if (building) entries.push({ label: t("reports.filters.building"), value: building.name });
  const floor = options.floors.find((item) => item.id === query.floorId);
  if (floor) entries.push({ label: t("reports.filters.floor"), value: floor.name });
  const apartment = options.apartments.find((item) => item.id === query.apartmentId);
  if (apartment) entries.push({ label: t("reports.filters.apartment"), value: apartment.label });
  const tenant = options.tenants.find((item) => item.tenancyId === query.tenancyId || item.id === query.tenantProfileId);
  if (tenant) entries.push({ label: t("reports.filters.tenant"), value: `${tenant.name} · ${tenant.unit}` });
  const admin = options.admins.find((item) => item.id === query.adminId);
  if (admin) entries.push({ label: t("reports.filters.admin"), value: admin.name });
  if (query.from || query.to) entries.push({ label: t("reports.filters.from"), value: `${query.from || "…"} → ${query.to || "…"}` });
  if (query.month) entries.push({ label: t("reports.filters.month"), value: query.month });
  if (query.year) entries.push({ label: t("reports.filters.year"), value: String(query.year) });
  if (query.status) entries.push({ label: t("reports.filters.status"), value: t(`status.${query.status}`) });
  if (query.groupBy) entries.push({ label: t("reports.filters.groupBy"), value: query.groupBy === "building" ? t("reports.filters.building") : t("reports.filters.tenant") });
  return entries;
}

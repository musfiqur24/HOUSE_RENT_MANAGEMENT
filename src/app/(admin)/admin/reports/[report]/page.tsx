export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";
import { REPORTS } from "@/modules/reports/definitions";
import { REPORT_IDS, reportQuerySchema, type ReportId } from "@/modules/reports/schema";
import { getReportFilterOptions, runReport, type ReportResult } from "@/modules/reports/service";
import { buildFilterMeta } from "@/modules/reports/format";
import { ReportFilterBar } from "@/modules/reports/components/report-filter-bar";
import { ReportTable } from "@/modules/reports/components/report-table";
import { Download, FileSpreadsheet } from "lucide-react";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ReportDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ report: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { report } = await params;
  if (!REPORT_IDS.includes(report as ReportId)) notFound();
  const reportId = report as ReportId;
  const definition = REPORTS[reportId];
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "TENANT") redirect("/portal/dashboard");

  const raw = await searchParams;
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first) flat[key] = first;
  }

  const [t, options] = await Promise.all([getTranslations(), getReportFilterOptions(user)]);
  const translate = (key: string, params?: Record<string, string | number>) => t(key as never, params as never);

  const parsed = reportQuerySchema.safeParse({ ...flat, report: reportId });
  let result: ReportResult | null = null;
  let error: string | null = null;
  if (!parsed.success) {
    error = parsed.error.issues[0]?.message || t("errors.generic");
  } else {
    try {
      result = await runReport(parsed.data, user);
    } catch (err) {
      error = err instanceof AppError ? err.message : t("errors.generic");
    }
  }

  const base = new URLSearchParams();
  for (const [key, value] of Object.entries(flat)) {
    if (value && key !== "page") base.set(key, value);
  }
  const exportBase = new URLSearchParams(base);
  exportBase.delete("sort");
  exportBase.delete("dir");
  const exportHref = (format: "csv" | "pdf") => `/api/reports/${reportId}/export?format=${format}&${exportBase.toString()}`;
  const pageHref = (page: number) => {
    const next = new URLSearchParams(base);
    next.set("page", String(page));
    return `?${next.toString()}`;
  };
  const sortHref = (key: string) => {
    const next = new URLSearchParams(base);
    const isCurrent = (result?.query.sort || flat.sort) === key;
    next.set("sort", key);
    next.set("dir", isCurrent && (result?.query.dir || flat.dir) === "asc" ? "desc" : "asc");
    next.delete("page");
    return `?${next.toString()}`;
  };
  const activeFilters = result ? buildFilterMeta(result.query, options, translate) : [];
  const totalPages = result ? Math.max(1, Math.ceil(result.totalRows / result.pageSize)) : 1;

  return (
    <>
      <PageTitle
        title={translate(definition.titleKey)}
        subtitle={translate(definition.descriptionKey)}
        action={
          result ? (
            <div className="flex flex-wrap gap-2">
              <a href={exportHref("csv")} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium hover:bg-slate-50">
                <FileSpreadsheet className="h-4 w-4" /> {t("common.exportCsv")}
              </a>
              <a href={exportHref("pdf")} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700">
                <Download className="h-4 w-4" /> {t("common.downloadPdf")}
              </a>
            </div>
          ) : undefined
        }
      />

      <Link href="/admin/reports" className="mb-4 inline-block text-sm text-brand-700">← {t("reports.title")}</Link>

      <ReportFilterBar filters={definition.filters} options={options} defaults={flat} />

      {activeFilters.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5 text-xs">
          <span className="font-medium text-slate-500">{t("reports.filters.active")}:</span>
          {activeFilters.map((filter, index) => (
            <span key={index} className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
              {filter.label}: {filter.value}
            </span>
          ))}
        </div>
      )}

      {error && (
        <Card>
          <CardContent className="p-6 text-sm text-slate-600">
            {error}
          </CardContent>
        </Card>
      )}

      {result && (
        <>
          <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
            <span>{t("reports.table.rows", { count: result.totalRows })}</span>
            <span>{t("common.page")} {result.page} {t("common.of")} {totalPages}</span>
          </div>
          <ReportTable result={result} sortHref={sortHref} />
          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-2 text-sm">
              {result.page > 1 ? <Link href={pageHref(result.page - 1)} className="font-medium text-brand-700">← {t("common.back")}</Link> : <span />}
              <span className="text-xs text-slate-500">{result.page} / {totalPages}</span>
              {result.page < totalPages ? <Link href={pageHref(result.page + 1)} className="font-medium text-brand-700">{t("common.open")} →</Link> : <span />}
            </nav>
          )}
        </>
      )}
    </>
  );
}

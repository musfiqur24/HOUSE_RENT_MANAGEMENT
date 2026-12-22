import { NextRequest } from "next/server";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { AppError } from "@/lib/errors";
import { generateReportPdf } from "@/lib/pdf";
import { pdfTranslator } from "@/i18n/messages";
import { REPORTS } from "@/modules/reports/definitions";
import { REPORT_IDS, reportQuerySchema, type ReportId } from "@/modules/reports/schema";
import { getReportFilterOptions, runReport } from "@/modules/reports/service";
import { buildFilterMeta, buildReportCsv, displayReportCell, reportSummaryMeta } from "@/modules/reports/format";
import { writeAudit } from "@/modules/audit/service";
import { getSettings } from "@/modules/settings/service";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const formatSchema = z.enum(["csv", "pdf"]);

export async function GET(request: NextRequest, ctx: { params: Promise<{ report: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    requireAdmin(user);
    const { report } = await ctx.params;
    if (!REPORT_IDS.includes(report as ReportId)) throw new AppError("Unknown report", 404, "NOT_FOUND");
    const reportId = report as ReportId;
    const definition = REPORTS[reportId];

    const params = Object.fromEntries(request.nextUrl.searchParams);
    const format = formatSchema.parse(params.format || "csv");
    const input = { ...params, report: reportId };
    delete (input as Record<string, unknown>).format;
    delete (input as Record<string, unknown>).page;
    delete (input as Record<string, unknown>).pageSize;

    if (format === "pdf" && !rateLimit(clientKey(request, `report-pdf:${user.sub}`), 10, 60_000).allowed) {
      throw new AppError("Too many PDF requests", 429, "RATE_LIMITED");
    }

    const result = await runReport(reportQuerySchema.parse(input), user, { forExport: true });
    const [options, locale, settings] = await Promise.all([getReportFilterOptions(user), getLocale(), getSettings()]);
    const t = pdfTranslator(locale);
    const filters = buildFilterMeta(result.query, options, t);

    await writeAudit({
      ownerId: user.role === "ADMIN" ? user.sub : undefined,
      actorId: user.sub,
      action: "report.export",
      entityType: "Report",
      entityId: reportId,
      after: { format, filters: result.query },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      const csv = buildReportCsv(result, t);
      return new Response(`\uFEFF${csv}`, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="report-${reportId}-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const columns = definition.columns;
    const pdf = await generateReportPdf({
      orgName: (settings as any)?.orgName || "Home Rental",
      title: t(definition.titleKey),
      subtitle: t(definition.descriptionKey),
      locale,
      generatedBy: user.name,
      generatedAt: new Date(),
      filters,
      summary: reportSummaryMeta(result, locale, t),
      columns: columns.map((column) => ({ label: t(column.labelKey), align: column.align })),
      rows: result.rows.map((row) => columns.map((column) => displayReportCell(row[column.key], column, locale, t))),
      totals: result.totals
        ? columns.map((column, index) => (index === 0 ? t("reports.table.totals") : result.totals?.[column.key] != null ? displayReportCell(result.totals[column.key], column, locale, t) : ""))
        : undefined,
      landscape: definition.landscape,
      note: t("reports.exportAudit"),
    });

    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="report-${reportId}-${stamp}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return new Response(JSON.stringify({ error: err.message }), { status: err.status });
    if (err instanceof z.ZodError) return new Response(JSON.stringify({ error: "Invalid query", issues: err.issues }), { status: 400 });
    console.error("[report-export] failed", err);
    return new Response(JSON.stringify({ error: "Export failed" }), { status: 500 });
  }
}

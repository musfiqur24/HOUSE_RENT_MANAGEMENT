import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/ui/primitives";
import { displayReportCell } from "../format";
import type { ReportResult } from "../service";

/** Report results: table on desktop, one card per row on mobile, DB totals row. */
export async function ReportTable({
  result,
  sortHref,
}: {
  result: ReportResult;
  sortHref?: (key: string) => string;
}) {
  const t = await getTranslations();
  const locale = await getLocale();
  const translate = (key: string, params?: Record<string, string | number>) => t(key as never, params as never);
  const columns = result.definition.columns;

  if (result.rows.length === 0) {
    return <EmptyState title={t("reports.table.empty")} />;
  }

  const header = (key: string, label: string) => {
    if (!sortHref) return label;
    return (
      <Link href={sortHref(key)} className="inline-flex items-center gap-1 hover:text-brand-700">
        {label}
        {result.query.sort === key && <span aria-hidden>{result.query.dir === "asc" ? "↑" : "↓"}</span>}
      </Link>
    );
  };

  return (
    <div>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className={`whitespace-nowrap px-3 py-2 ${column.align === "right" ? "text-right" : ""}`}>
                  {header(column.key, translate(column.labelKey))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {result.rows.map((row, index) => (
              <tr key={index} className="hover:bg-slate-50/60">
                {columns.map((column) => (
                  <td key={column.key} className={`whitespace-nowrap px-3 py-2 ${column.align === "right" ? "text-right" : ""}`}>
                    {displayReportCell(row[column.key], column, locale, translate)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {result.totals && (
            <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
              <tr>
                {columns.map((column, index) => (
                  <td key={column.key} className={`whitespace-nowrap px-3 py-2 ${column.align === "right" ? "text-right" : ""}`}>
                    {index === 0
                      ? t("reports.table.totals")
                      : result.totals?.[column.key] != null
                        ? displayReportCell(result.totals[column.key], column, locale, translate)
                        : ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {result.rows.map((row, index) => (
          <div key={index} className="rounded-xl border border-slate-200 p-3">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {columns.map((column) => (
                <div key={column.key} className={column.align === "right" ? "text-right" : ""}>
                  <dt className="text-[11px] uppercase tracking-wide text-slate-400">{translate(column.labelKey)}</dt>
                  <dd className="font-medium">{displayReportCell(row[column.key], column, locale, translate)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        {result.totals && (
          <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-800">{t("reports.table.totals")}</p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {columns.map((column) =>
                result.totals?.[column.key] != null ? (
                  <div key={column.key}>
                    <dt className="text-[11px] text-brand-700/70">{translate(column.labelKey)}</dt>
                    <dd className="font-semibold">{displayReportCell(result.totals[column.key], column, locale, translate)}</dd>
                  </div>
                ) : null
              )}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}

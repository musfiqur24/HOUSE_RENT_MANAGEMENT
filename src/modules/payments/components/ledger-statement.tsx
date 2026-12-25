import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/primitives";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { formatDateLocalized, formatMoneyLocalized } from "@/lib/format";
import type { TenancyStatement } from "../service";

export type LedgerFilterValues = { type?: string; from?: string; to?: string };

/** Full append-only statement with filters and a PDF download link. */
export async function LedgerStatement({
  statement,
  tenancyId,
  filter = {},
}: {
  statement: TenancyStatement;
  tenancyId: string;
  filter?: LedgerFilterValues;
}) {
  const t = await getTranslations("payments.ledger");
  const common = await getTranslations("common");
  const locale = await getLocale();
  const money = (value: number) => formatMoneyLocalized(value, locale);
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value) as [string, string][]).toString();
  const pdfHref = `/api/tenancies/${tenancyId}/statement.pdf${query ? `?${query}` : ""}`;
  const csvHref = `/api/tenancies/${tenancyId}/statement.csv${query ? `?${query}` : ""}`;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t("title")}</h3>
        <div className="flex gap-2">
          <a href={csvHref} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
            {common("exportCsv")}
          </a>
          <a href={pdfHref} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
            {common("downloadPdf")}
          </a>
        </div>
      </div>

      <form method="get" className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">{t("type")}</span>
          <AutoSubmitSelect name="type" defaultValue={filter.type || ""} className="w-44">
            <option value="">{common("all")}</option>
            {(["INVOICE", "PAYMENT", "ADJUSTMENT", "CREDIT_APPLIED", "REVERSAL"] as const).map((type) => (
              <option key={type} value={type}>{t(`types.${type}`)}</option>
            ))}
          </AutoSubmitSelect>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">{t("date")}</span>
          <input type="date" name="from" defaultValue={filter.from || ""} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">→</span>
          <input type="date" name="to" defaultValue={filter.to || ""} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2" />
        </label>
        <button type="submit" className="min-h-9 rounded-lg bg-brand-600 px-3 font-medium text-white">{common("apply")}</button>
        <a href="?" className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-2">{common("reset")}</a>
      </form>

      {statement.ledger.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{t("empty")}</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">{t("date")}</th>
                  <th className="px-3 py-2">{t("type")}</th>
                  <th className="px-3 py-2">{t("note")}</th>
                  <th className="px-3 py-2 text-right">{t("debit")}</th>
                  <th className="px-3 py-2 text-right">{t("credit")}</th>
                  <th className="px-3 py-2 text-right">{t("balance")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {statement.ledger.map((entry) => (
                  <tr key={String(entry._id)}>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">{formatDateLocalized(entry.date, locale)}</td>
                    <td className="px-3 py-2"><Badge tone={entry.type === "PAYMENT" ? "green" : entry.type === "REVERSAL" ? "red" : entry.type === "CREDIT_APPLIED" ? "blue" : "slate"}>{t(`types.${entry.type}`)}</Badge></td>
                    <td className="px-3 py-2 text-xs text-slate-600">{entry.note || entry.refType || "—"}</td>
                    <td className="px-3 py-2 text-right">{entry.debit ? money(entry.debit) : "—"}</td>
                    <td className="px-3 py-2 text-right">{entry.credit ? money(entry.credit) : "—"}</td>
                    <td className={`px-3 py-2 text-right font-medium ${entry.runningBalance < 0 ? "text-blue-600" : ""}`}>{money(entry.runningBalance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50 text-xs font-medium">
                <tr>
                  <td className="px-3 py-2" colSpan={3}>{t("closing")}</td>
                  <td className="px-3 py-2 text-right">{money(statement.ledgerSummary.debit)}</td>
                  <td className="px-3 py-2 text-right">{money(statement.ledgerSummary.credit)}</td>
                  <td className="px-3 py-2 text-right">{money(statement.ledgerSummary.closingBalance)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="space-y-2 md:hidden">
            {statement.ledger.map((entry) => (
              <div key={String(entry._id)} className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={entry.type === "PAYMENT" ? "green" : entry.type === "REVERSAL" ? "red" : entry.type === "CREDIT_APPLIED" ? "blue" : "slate"}>{t(`types.${entry.type}`)}</Badge>
                  <span className="text-xs text-slate-500">{formatDateLocalized(entry.date, locale)}</span>
                </div>
                <p className="mt-2 text-xs text-slate-600">{entry.note || entry.refType || "—"}</p>
                <div className="mt-2 flex justify-between text-xs">
                  <span className="text-slate-500">{t("debit")}: {entry.debit ? money(entry.debit) : "—"}</span>
                  <span className="text-slate-500">{t("credit")}: {entry.credit ? money(entry.credit) : "—"}</span>
                  <span className="font-medium">{t("balance")}: {money(entry.runningBalance)}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

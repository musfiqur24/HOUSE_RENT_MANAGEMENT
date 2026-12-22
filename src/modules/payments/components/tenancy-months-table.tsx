import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/primitives";
import { formatDateLocalized, formatMoneyLocalized, formatMonthLabel } from "@/lib/format";
import { monthKey } from "@/lib/utils";
import type { TenancyStatement } from "../service";

function tone(status: string): "green" | "amber" | "red" | "blue" | "slate" {
  if (status === "PAID") return "green";
  if (status === "OVERDUE") return "red";
  if (status === "PARTIALLY_PAID") return "amber";
  if (status === "VOID") return "slate";
  return "blue";
}

/** Month-by-month invoice table; cards on mobile, table on desktop. */
export async function TenancyMonthsTable({ statement }: { statement: TenancyStatement }) {
  const t = await getTranslations("payments.months");
  const statusT = await getTranslations("status");
  const locale = await getLocale();
  const money = (value: number) => formatMoneyLocalized(value, locale);
  const rows = statement.months;

  if (rows.length === 0) return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{t("noInvoices")}</p>;

  return (
    <div>
      <h3 className="mb-3 font-semibold">{t("title")}</h3>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">{t("month")}</th>
              <th className="px-3 py-2 text-right">{t("billed")}</th>
              <th className="px-3 py-2 text-right">{t("paid")}</th>
              <th className="px-3 py-2 text-right">{t("balance")}</th>
              <th className="px-3 py-2">{t("status")}</th>
              <th className="px-3 py-2">{t("paidOn")}</th>
              <th className="px-3 py-2">{t("allocatedFrom")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const firstPayment = row.allocations.find((allocation) => allocation.source === "PAYMENT" && allocation.receiptNo);
              const paidLater = row.paidOn && monthKey(new Date(row.paidOn)) > row.period;
              return (
                <tr key={row.invoiceId} className="align-top">
                  <td className="px-3 py-2 font-medium">{formatMonthLabel(row.period, locale)}</td>
                  <td className="px-3 py-2 text-right">{money(row.billed)}</td>
                  <td className="px-3 py-2 text-right">{money(row.paid)}</td>
                  <td className={`px-3 py-2 text-right font-medium ${row.balance > 0 ? "text-rose-600" : "text-slate-600"}`}>{money(row.balance)}</td>
                  <td className="px-3 py-2">
                    <Badge tone={tone(row.status)}>{statusT(row.status as never)}</Badge>
                    {row.paid > 0 && row.balance > 0 && (
                      <p className="mt-1 text-[11px] text-amber-700">{t("partial", { paid: money(row.paid), total: money(row.billed) })}</p>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-600">{row.paidOn ? formatDateLocalized(row.paidOn, locale) : "—"}</td>
                  <td className="px-3 py-2 text-xs">
                    {row.allocations.length === 0 && <span className="text-slate-400">—</span>}
                    {row.allocations.map((allocation, index) => (
                      <p key={index} className={allocation.source === "CREDIT" ? "text-blue-600" : "text-slate-600"}>
                        {allocation.source === "CREDIT" ? t("creditApplied") : t("paymentRef", { receipt: allocation.receiptNo || "—" })} · {money(allocation.amount)}
                      </p>
                    ))}
                    {paidLater && firstPayment && (
                      <p className="mt-1 text-[11px] font-medium text-brand-700">
                        {t("paidLater", { month: formatMonthLabel(monthKey(new Date(row.paidOn!)), locale), receipt: firstPayment.receiptNo || "—" })}
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {rows.map((row) => (
          <div key={row.invoiceId} className="rounded-xl border border-slate-200 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{formatMonthLabel(row.period, locale)}</p>
              <Badge tone={tone(row.status)}>{statusT(row.status as never)}</Badge>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div><p className="text-slate-400">{t("billed")}</p><p className="font-medium">{money(row.billed)}</p></div>
              <div><p className="text-slate-400">{t("paid")}</p><p className="font-medium">{money(row.paid)}</p></div>
              <div><p className="text-slate-400">{t("balance")}</p><p className={row.balance > 0 ? "font-medium text-rose-600" : "font-medium"}>{money(row.balance)}</p></div>
            </div>
            {row.paid > 0 && row.balance > 0 && <p className="mt-2 text-xs text-amber-700">{t("partial", { paid: money(row.paid), total: money(row.billed) })}</p>}
            {row.paidOn && <p className="mt-1 text-[11px] text-slate-500">{t("paidOn")}: {formatDateLocalized(row.paidOn, locale)}</p>}
            {row.allocations.map((allocation, index) => (
              <p key={index} className="text-[11px] text-slate-500">
                {allocation.source === "CREDIT" ? t("creditApplied") : t("paymentRef", { receipt: allocation.receiptNo || "—" })} · {money(allocation.amount)}
              </p>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

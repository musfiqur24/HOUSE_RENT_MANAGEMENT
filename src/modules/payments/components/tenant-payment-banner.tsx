import { getLocale, getTranslations } from "next-intl/server";
import { formatMoneyLocalized } from "@/lib/format";
import type { TenancyStatement } from "../service";

/** Plain-language banner for the tenant portal. */
export async function TenantPaymentBanner({ statement }: { statement: TenancyStatement }) {
  const t = await getTranslations("payments.banner");
  const locale = await getLocale();
  const { summary } = statement;
  if (summary.monthsOverdue > 0) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {t("unpaid", { months: summary.monthsOverdue, amount: formatMoneyLocalized(summary.outstanding, locale) })}
      </div>
    );
  }
  if (summary.credit > 0) {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        {t("credit", { amount: formatMoneyLocalized(summary.credit, locale) })}
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{t("clear")}</div>
  );
}

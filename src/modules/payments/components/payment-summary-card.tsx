import { getLocale, getTranslations } from "next-intl/server";
import { AppCard } from "@/components/ui/app-card";
import { formatDateLocalized, formatMoneyLocalized } from "@/lib/format";
import { Wallet } from "lucide-react";
import type { TenancyStatement } from "../service";

/** Billed / paid / outstanding / credit / overdue headline for one tenancy. */
export async function PaymentSummaryCard({ statement }: { statement: TenancyStatement }) {
  const t = await getTranslations("payments.summary");
  const locale = await getLocale();
  const { summary } = statement;
  const items = [
    { label: t("billed"), value: formatMoneyLocalized(summary.totalBilled, locale) },
    { label: t("paid"), value: formatMoneyLocalized(summary.totalPaid, locale) },
    { label: t("outstanding"), value: formatMoneyLocalized(summary.outstanding, locale), tone: summary.outstanding > 0 ? "text-rose-600" : "text-slate-900" },
    { label: t("credit"), value: formatMoneyLocalized(summary.credit, locale), tone: summary.credit > 0 ? "text-blue-600" : "text-slate-900" },
    { label: t("monthsOverdue"), value: String(summary.monthsOverdue), tone: summary.monthsOverdue > 0 ? "text-rose-600" : "text-slate-900" },
    {
      label: t("lastPayment"),
      value: summary.lastPaymentAt ? formatDateLocalized(summary.lastPaymentAt, locale) : t("noLastPayment"),
    },
  ];
  return (
    <AppCard
      icon={Wallet}
      title={t("title")}
      action={summary.maxDaysOverdue > 0 ? <span className="text-xs font-medium text-rose-600">{t("maxDaysOverdue", { days: summary.maxDaysOverdue })}</span> : undefined}
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <p className="text-xs text-ink-muted">{item.label}</p>
            <p className={`mt-0.5 truncate text-sm font-semibold sm:text-base ${item.tone || "text-slate-900"}`}>{item.value}</p>
          </div>
        ))}
      </div>
    </AppCard>
  );
}

import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getPublicInvoiceDocument, resolveInvoiceAccessLink } from "@/modules/payments/service";
import { getSettings } from "@/modules/settings/service";
import { pdfTranslator } from "@/i18n/messages";
import { formatDateTimeDhaka, formatMoneyLocalized, formatMonthLabel } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { Download, Languages } from "lucide-react";

export const dynamic = "force-dynamic";

// The document is private: never index or follow it.
export const metadata: Metadata = {
  title: "Invoice receipt",
  robots: { index: false, follow: false, nocache: true },
};

export default async function PublicInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang } = await searchParams;
  const headerStore = await headers();
  const ip = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`public-invoice:${ip}`, 30, 60_000).allowed) notFound();

  const link = await resolveInvoiceAccessLink(token);
  if (!link) notFound();
  const document = await getPublicInvoiceDocument(link);
  if (!document) notFound();

  const settings: any = await getSettings();
  const locale = lang === "bn" || lang === "en" ? lang : document.tenantLocale;
  const t = pdfTranslator(locale);
  const money = (value: number) => formatMoneyLocalized(value, locale, settings?.currency || "BDT");
  const allocations: Array<{ period: string; amount: number }> = document.payment.receiptSnapshot?.allocations || [];

  return (
    <div className="min-h-screen bg-slate-100 px-3 py-6 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <a
            href={`?lang=${locale === "bn" ? "en" : "bn"}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium"
          >
            <Languages className="h-4 w-4" /> {locale === "bn" ? "EN" : "বাং"}
          </a>
          <a
            href={`/i/${token}/pdf?lang=${locale}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Download className="h-4 w-4" /> {t("publicInvoice.download")}
          </a>
        </div>

        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="border-b border-slate-100 bg-gradient-to-r from-brand-50 to-white px-5 py-5">
            <p className="text-lg font-bold text-brand-900">{settings?.orgName || "Home Rental"}</p>
            <p className="text-xs text-slate-500">{t("common.appName")}</p>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
              <h1 className="text-xl font-semibold">{t("publicInvoice.receipt")}</h1>
              <p className="font-mono text-sm text-slate-600">{document.payment.receiptNo || String(document.payment._id).slice(-8)}</p>
            </div>
          </header>

          <div className="space-y-5 px-5 py-5 text-sm">
            <div className="grid grid-cols-2 gap-4">
              <Detail label={t("reports.columns.tenant")} value={document.tenantName} />
              <Detail label={t("reports.columns.unit")} value={document.unit} />
              <Detail label={t("payments.detail.paidAt")} value={formatDateTimeDhaka(document.payment.paidAt, locale)} />
              <Detail label={t("payments.detail.method")} value={t(`methods.${document.payment.method}`)} />
              <Detail label={t("payments.detail.reference")} value={document.payment.reference || "—"} />
              <Detail label={t("publicInvoice.phone")} value={document.phoneLast4 ? `••••${document.phoneLast4}` : "—"} />
            </div>

            {allocations.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">{t("payments.months.month")}</th>
                      <th className="px-3 py-2 text-right">{t("common.amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allocations.map((allocation, index) => (
                      <tr key={index}>
                        <td className="px-3 py-2">{allocation.period ? formatMonthLabel(allocation.period, locale) : "—"}</td>
                        <td className="px-3 py-2 text-right">{money(allocation.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">{t("payments.summary.paid")}</p>
                <p className="text-lg font-semibold">{money(document.payment.amount)}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">{t("payments.summary.credit")}</p>
                <p className="text-lg font-semibold text-blue-700">{money(document.payment.creditAmount || 0)}</p>
              </div>
            </div>

            <p className="text-xs text-slate-500">{t("publicInvoice.expires", { date: formatDateTimeDhaka(document.expiresAt, locale) })}</p>
          </div>
        </article>
        <p className="mt-3 text-center text-[11px] text-slate-400">{t("publicInvoice.noIndex")}</p>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 font-medium">{value}</p>
    </div>
  );
}

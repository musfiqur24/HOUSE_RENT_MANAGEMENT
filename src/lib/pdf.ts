import { renderHtmlToPdf } from "./pdf-render/render";
import { escapeHtml, pdfDocument, pdfSummary, pdfTable, type PdfColumn, type PdfMeta } from "./pdf-render/html";
import { formatDateLocalized, formatDateTimeDhaka, formatMoneyLocalized, formatMonthLabel } from "./format";
import { pdfTranslator } from "@/i18n/messages";
import type { TenancyStatement } from "@/modules/payments/service";

export type InvoicePdfContext = {
  orgName: string;
  tenantName: string;
  unit: string;
  currency: string;
  locale?: string;
  invoiceLink?: string;
};

export type ReceiptPdfContext = {
  orgName: string;
  tenantName: string;
  unit: string;
  currency: string;
  locale?: string;
  smsStatus?: string | null;
  remainingBalance?: number;
  credit?: number;
  allocations?: Array<{ period: string; amount: number }>;
};

export type StatementPdfContext = {
  orgName: string;
  tenantName: string;
  unit: string;
  currency: string;
  locale?: string;
  generatedBy?: string;
  filters?: PdfMeta[];
};

export type ReportPdfInput = {
  orgName: string;
  title: string;
  subtitle?: string;
  locale?: string;
  generatedBy?: string;
  generatedAt?: Date;
  filters?: PdfMeta[];
  summary?: PdfMeta[];
  columns: Array<{ label: string; align?: "left" | "right" | "center" }>;
  rows: Array<Array<string | number>>;
  totals?: Array<string | number>;
  landscape?: boolean;
  note?: string;
};

export async function generateInvoicePdf(invoice: any, context: InvoicePdfContext) {
  const locale = context.locale || "en";
  const t = pdfTranslator(locale);
  const money = (value: number) => formatMoneyLocalized(value, locale, context.currency);
  const meta: PdfMeta[] = [
    { label: t("payments.ledger.reference"), value: invoice.invoiceNo || String(invoice._id) },
    { label: t("billing.period"), value: invoice.period ? formatMonthLabel(invoice.period, locale) : "—" },
    { label: t("reports.columns.tenant"), value: context.tenantName },
    { label: t("reports.columns.unit"), value: context.unit },
    { label: t("billing.dueDate"), value: formatDateLocalized(invoice.dueDate, locale) },
    { label: t("common.status"), value: t(`status.${invoice.status}`) },
  ];
  const columns: PdfColumn[] = [{ label: t("billing.lineItems") }, { label: t("common.amount"), align: "right" }];
  const rows = (invoice.lineItems || []).map((line: any) => [line.name, money(line.amount)]);
  const body =
    pdfSummary([
      { label: t("common.total"), value: money(invoice.total || 0) },
      { label: t("payments.months.paid"), value: money(invoice.paidAmount || 0) },
      { label: t("payments.months.balance"), value: money(invoice.balance || 0) },
    ]) +
    pdfTable({ columns, rows, totals: [t("common.total"), money(invoice.total || 0)] }) +
    (context.invoiceLink ? `<p class="note">${escapeHtml(context.invoiceLink)}</p>` : "");

  return renderHtmlToPdf(
    pdfDocument({
      orgName: context.orgName,
      title: t("publicInvoice.invoice"),
      subtitle: `${context.tenantName} · ${context.unit}`,
      meta,
      locale,
      body,
      note: t("publicInvoice.noIndex"),
    }),
    { footerLeft: `${context.orgName} · ${invoice.invoiceNo || ""}` }
  );
}

export async function generateReceiptPdf(payment: any, context: ReceiptPdfContext) {
  const locale = context.locale || "en";
  const t = pdfTranslator(locale);
  const money = (value: number) => formatMoneyLocalized(value, locale, context.currency);
  const allocations: Array<{ period: string; amount: number }> = context.allocations?.length
    ? context.allocations
    : (payment.receiptSnapshot?.allocations || []).map((allocation: any) => ({ period: allocation.period, amount: Number(allocation.amount) || 0 }));
  const meta: PdfMeta[] = [
    { label: t("payments.detail.receiptNo"), value: payment.receiptNo || String(payment._id) },
    { label: t("payments.ledger.date"), value: formatDateTimeDhaka(payment.paidAt, locale) },
    { label: t("reports.columns.tenant"), value: context.tenantName },
    { label: t("reports.columns.unit"), value: context.unit },
    { label: t("payments.detail.method"), value: t(`methods.${payment.method}`) },
    { label: t("payments.detail.reference"), value: payment.reference || "—" },
  ];
  const summary: PdfMeta[] = [{ label: t("payments.summary.paid"), value: money(payment.amount || 0) }];
  if (typeof context.credit === "number" || payment.creditAmount) {
    summary.push({ label: t("payments.summary.credit"), value: money(context.credit ?? payment.creditAmount ?? 0) });
  }
  if (typeof context.remainingBalance === "number") {
    summary.push({ label: t("payments.summary.outstanding"), value: money(context.remainingBalance) });
  }
  if (context.smsStatus) summary.push({ label: t("sms.title"), value: context.smsStatus });

  const allocationsTable = allocations.length
    ? pdfTable({
        columns: [{ label: t("payments.months.month") }, { label: t("common.amount"), align: "right" }],
        rows: allocations.map((allocation) => [allocation.period ? formatMonthLabel(allocation.period, locale) : "—", money(allocation.amount)]),
        totals: [t("common.total"), money(allocations.reduce((sum, allocation) => sum + allocation.amount, 0))],
      })
    : "";

  return renderHtmlToPdf(
    pdfDocument({
      orgName: context.orgName,
      title: t("publicInvoice.receipt"),
      subtitle: `${context.tenantName} · ${context.unit}`,
      meta,
      locale,
      body: pdfSummary(summary) + allocationsTable,
      note: t("publicInvoice.noIndex"),
    }),
    { footerLeft: `${context.orgName} · ${payment.receiptNo || ""}` }
  );
}

export async function generateStatementPdf(statement: TenancyStatement, context: StatementPdfContext) {
  const locale = context.locale || "en";
  const t = pdfTranslator(locale);
  const money = (value: number) => formatMoneyLocalized(value, locale, context.currency);
  const { summary } = statement;
  const meta: PdfMeta[] = [
    { label: t("reports.columns.tenant"), value: context.tenantName },
    { label: t("reports.columns.unit"), value: context.unit },
    { label: t("common.generatedAt", { date: formatDateTimeDhaka(new Date(), locale) }), value: context.generatedBy || "System" },
  ];
  const monthsTable = pdfTable({
    columns: [
      { label: t("payments.months.month") },
      { label: t("payments.months.billed"), align: "right" },
      { label: t("payments.months.paid"), align: "right" },
      { label: t("payments.months.balance"), align: "right" },
      { label: t("payments.months.status") },
      { label: t("payments.months.paidOn") },
    ],
    rows: statement.months.map((month) => [
      formatMonthLabel(month.period, locale),
      money(month.billed),
      money(month.paid),
      money(month.balance),
      t(`status.${month.status}`),
      month.paidOn ? formatDateLocalized(month.paidOn, locale) : "—",
    ]),
    totals: [t("common.total"), money(summary.totalBilled), money(summary.totalPaid), money(summary.outstanding), "", ""],
  });
  const ledgerTable = pdfTable({
    columns: [
      { label: t("payments.ledger.date") },
      { label: t("payments.ledger.type") },
      { label: t("payments.ledger.note") },
      { label: t("payments.ledger.debit"), align: "right" },
      { label: t("payments.ledger.credit"), align: "right" },
      { label: t("payments.ledger.balance"), align: "right" },
    ],
    rows: statement.ledger.map((entry: any) => [
      formatDateLocalized(entry.date, locale),
      t(`payments.ledger.types.${entry.type}`),
      entry.note || entry.refType || "—",
      entry.debit ? money(entry.debit) : "—",
      entry.credit ? money(entry.credit) : "—",
      money(entry.runningBalance),
    ]),
    totals: [t("payments.ledger.closing"), "", "", money(statement.ledgerSummary.debit), money(statement.ledgerSummary.credit), money(statement.ledgerSummary.closingBalance)],
  });

  return renderHtmlToPdf(
    pdfDocument({
      orgName: context.orgName,
      title: locale === "bn" ? "ভাড়াটিয়ার স্টেটমেন্ট" : "TENANT STATEMENT",
      subtitle: `${context.tenantName} · ${context.unit}`,
      meta,
      filters: context.filters,
      locale,
      landscape: true,
      body:
        pdfSummary([
          { label: t("payments.summary.billed"), value: money(summary.totalBilled) },
          { label: t("payments.summary.paid"), value: money(summary.totalPaid) },
          { label: t("payments.summary.outstanding"), value: money(summary.outstanding) },
          { label: t("payments.summary.credit"), value: money(summary.credit) },
          { label: t("payments.summary.monthsOverdue"), value: String(summary.monthsOverdue) },
          { label: t("payments.summary.lastPayment"), value: summary.lastPaymentAt ? formatDateLocalized(summary.lastPaymentAt, locale) : "—" },
        ]) +
        monthsTable +
        `<h2 class="section-title">${escapeHtml(t("payments.ledger.title"))}</h2>` +
        ledgerTable,
    }),
    { landscape: true, footerLeft: `${context.orgName} · ${context.generatedBy || ""}` }
  );
}

export async function generateReportPdf(input: ReportPdfInput) {
  const locale = input.locale || "en";
  const t = pdfTranslator(locale);
  const generatedAt = input.generatedAt || new Date();
  const meta: PdfMeta[] = [
    { label: t("reports.title"), value: input.title },
    { label: t("common.generatedAt", { date: formatDateTimeDhaka(generatedAt, locale) }), value: input.generatedBy || "System" },
  ];
  return renderHtmlToPdf(
    pdfDocument({
      orgName: input.orgName,
      title: input.title,
      subtitle: input.subtitle,
      meta,
      filters: input.filters,
      locale,
      landscape: input.landscape,
      body: (input.summary?.length ? pdfSummary(input.summary) : "") + pdfTable({ columns: input.columns, rows: input.rows, totals: input.totals }),
      note: input.note ?? t("reports.exportAudit"),
    }),
    { landscape: input.landscape, footerLeft: `${input.orgName} · ${input.generatedBy || ""}` }
  );
}

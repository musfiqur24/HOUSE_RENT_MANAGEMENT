import { pdfFontFaceCss } from "./fonts";

export type PdfMeta = { label: string; value: string };
export type PdfColumn = { label: string; align?: "left" | "right" | "center" };

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}

function documentCss(landscape: boolean) {
  return `
${pdfFontFaceCss()}
@page { size: A4 ${landscape ? "landscape" : "portrait"}; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: 'Inter', 'Noto Sans Bengali', sans-serif;
  color: #0f172a;
  font-size: 10.5px;
  line-height: 1.5;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
:lang(bn) { line-height: 1.8; }
h1, h2, h3, p { margin: 0; }
.doc-header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #16795c; padding-bottom: 10px; }
.org { font-size: 16px; font-weight: 700; color: #0a4636; }
.muted { color: #64748b; font-size: 9.5px; }
.doc-title { text-align: right; }
.doc-title h1 { font-size: 15px; color: #0f172a; }
.doc-title p { color: #64748b; font-size: 9.5px; }
.meta { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px 16px; margin: 12px 0 8px; }
.meta .label { font-size: 8px; letter-spacing: .06em; text-transform: uppercase; color: #94a3b8; }
.meta .value { font-weight: 600; font-size: 10px; }
.filters { margin: 8px 0 12px; padding: 7px 9px; background: #f1f5f3; border: 1px solid #e2e8e5; border-radius: 6px; font-size: 9px; color: #475569; }
.filters strong { color: #0f172a; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th { background: #eef6f2; color: #0a4636; text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: .04em; padding: 6px; border-bottom: 1px solid #cfe2d9; }
td { padding: 6px; border-bottom: 1px solid #eef1f0; font-size: 9.5px; vertical-align: top; }
td.right, th.right { text-align: right; }
td.center, th.center { text-align: center; }
tfoot td { font-weight: 700; background: #f8faf9; border-top: 1.5px solid #cfe2d9; }
.summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 10px 0; }
.summary-card { border: 1px solid #e2e8e5; border-radius: 6px; padding: 7px 9px; background: #fbfdfc; }
.summary-card .label { font-size: 8px; text-transform: uppercase; letter-spacing: .05em; color: #94a3b8; }
.summary-card .value { font-size: 12px; font-weight: 700; margin-top: 1px; }
.note { margin-top: 12px; font-size: 9px; color: #64748b; }
.section-title { margin-top: 16px; font-size: 12px; font-weight: 700; color: #0a4636; }
`;
}

export function pdfDocument(options: {
  orgName: string;
  title: string;
  subtitle?: string;
  meta?: PdfMeta[];
  filters?: PdfMeta[];
  locale?: string;
  landscape?: boolean;
  body: string;
  note?: string;
}) {
  const meta = options.meta || [];
  const filters = options.filters || [];
  return `<!doctype html>
<html lang="${escapeHtml(options.locale || "en")}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(options.title)}</title>
<style>${documentCss(!!options.landscape)}</style>
</head>
<body>
<header class="doc-header">
  <div>
    <p class="org">${escapeHtml(options.orgName)}</p>
    <p class="muted">Home Rental Management System</p>
  </div>
  <div class="doc-title">
    <h1>${escapeHtml(options.title)}</h1>
    ${options.subtitle ? `<p>${escapeHtml(options.subtitle)}</p>` : ""}
  </div>
</header>
${meta.length ? `<div class="meta">${meta.map((item) => `<div><p class="label">${escapeHtml(item.label)}</p><p class="value">${escapeHtml(item.value)}</p></div>`).join("")}</div>` : ""}
${filters.length ? `<div class="filters"><strong>Filters:</strong> ${filters.map((filter, index) => `${escapeHtml(filter.label)}: ${escapeHtml(filter.value)}${index < filters.length - 1 ? " · " : ""}`).join("")}</div>` : ""}
<main>${options.body}</main>
${options.note ? `<p class="note">${escapeHtml(options.note)}</p>` : ""}
</body>
</html>`;
}

export function pdfTable(options: { columns: PdfColumn[]; rows: unknown[][]; totals?: unknown[] }) {
  const cell = (value: unknown, column?: PdfColumn) => `<td class="${column?.align || "left"}">${escapeHtml(value)}</td>`;
  return `<table>
<thead><tr>${options.columns.map((column) => `<th class="${column.align || "left"}">${escapeHtml(column.label)}</th>`).join("")}</tr></thead>
<tbody>${options.rows.length
    ? options.rows.map((row) => `<tr>${row.map((value, index) => cell(value, options.columns[index])).join("")}</tr>`).join("")
    : `<tr><td colSpan="${options.columns.length}" class="center">No data</td></tr>`}</tbody>
${options.totals ? `<tfoot><tr>${options.totals.map((value, index) => cell(value, options.columns[index])).join("")}</tr></tfoot>` : ""}
</table>`;
}

export function pdfSummary(items: PdfMeta[]) {
  if (!items.length) return "";
  return `<div class="summary-grid">${items
    .map((item) => `<div class="summary-card"><p class="label">${escapeHtml(item.label)}</p><p class="value">${escapeHtml(item.value)}</p></div>`)
    .join("")}</div>`;
}

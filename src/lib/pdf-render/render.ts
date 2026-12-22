import { acquireSlot, getPdfBrowser, releaseSlot } from "./browser";
import { env } from "@/lib/env";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}

/**
 * Prints HTML to A4 PDF with headless Chromium. Bangla shaping is handled by
 * Chromium + the embedded Noto Sans Bengali font, unlike pure-JS PDF libraries.
 */
export async function renderHtmlToPdf(
  html: string,
  options: { landscape?: boolean; footerLeft?: string; timeoutMs?: number } = {}
): Promise<Buffer> {
  const timeoutMs = options.timeoutMs ?? env.PDF_TIMEOUT_MS;
  await acquireSlot();
  const browser = await getPdfBrowser();
  const context = await browser.newContext();
  const page = await context.newPage();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const footer = `<div style="width:100%;font-size:8px;color:#64748b;padding:0 10mm;display:flex;justify-content:space-between;">
      <span>${escapeHtml(options.footerLeft || "Home Rental Management System")}</span>
      <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
    </div>`;
    const work = (async () => {
      await page.setContent(html, { waitUntil: "load", timeout: timeoutMs });
      await page.evaluate(async () => {
        await (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
      });
      return page.pdf({
        format: "A4",
        landscape: !!options.landscape,
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: "<div></div>",
        footerTemplate: footer,
        margin: { top: "11mm", right: "9mm", bottom: "15mm", left: "9mm" },
      });
    })();
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("PDF_TIMEOUT")), timeoutMs);
    });
    const pdf = await Promise.race([work, timeout]);
    return Buffer.from(pdf);
  } finally {
    if (timer) clearTimeout(timer);
    await page.close().catch(() => undefined);
    await context.close().catch(() => undefined);
    releaseSlot();
  }
}

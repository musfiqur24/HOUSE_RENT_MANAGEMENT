export const PAYMENT_SMS_PLACEHOLDERS = ["tenantName", "amount", "month", "unit", "receiptNo", "orgName"] as const;
export type PaymentSmsPlaceholder = (typeof PAYMENT_SMS_PLACEHOLDERS)[number];

export const DEFAULT_PAYMENT_SMS_TEMPLATE =
  "Hi {{tenantName}}, we received {{amount}} for {{month}} (Unit {{unit}}). Receipt: {{receiptNo}}. Thank you - {{orgName}}";

/**
 * Replaces {{placeholder}} tokens. Unknown placeholders are left untouched so a
 * typo is visible in the preview instead of silently disappearing.
 */
export function renderTemplate(template: string, vars: Record<string, string | number | null | undefined>): string {
  return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const value = vars[key];
    return value === undefined || value === null ? match : String(value);
  });
}

export type SmsEncoding = "ENGLISH" | "BANGLA";

/**
 * Simple per-part counter: GSM-7 English = 160 chars/part, Bangla (Unicode) = 70.
 * Counts code points so emoji/Bangla glyphs are not split in half.
 */
export function countSmsParts(text: string): { length: number; encoding: SmsEncoding; perPart: number; parts: number } {
  const value = String(text || "");
  const length = Array.from(value).length;
  const encoding: SmsEncoding = /[\u0980-\u09FF]/.test(value) ? "BANGLA" : "ENGLISH";
  const perPart = encoding === "BANGLA" ? 70 : 160;
  return { length, encoding, perPart, parts: Math.max(1, Math.ceil(length / perPart)) };
}

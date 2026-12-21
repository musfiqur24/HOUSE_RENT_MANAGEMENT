/**
 * Normalizes phone numbers to E.164.
 *
 * Bangladesh numbers are the primary case:
 *   01712345678     -> +8801712345678
 *   8801712345678   -> +8801712345678
 *   +8801712345678  -> +8801712345678
 *
 * Already-international numbers written with "+" are validated generically.
 * Returns null for anything that cannot be normalized safely.
 */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let value = String(input).trim().replace(/[\s\-().]/g, "");
  if (!value) return null;

  if (value.startsWith("00")) value = `+${value.slice(2)}`;

  if (value.startsWith("+")) return isValidE164(value) ? value : null;

  // Bangladesh country code without the plus sign.
  if (value.startsWith("880")) {
    const candidate = `+${value}`;
    return isValidE164(candidate) ? candidate : null;
  }

  // Local Bangladesh mobile format: 01[3-9]XXXXXXXX (11 digits).
  if (/^01[3-9]\d{8}$/.test(value)) return `+880${value.slice(1)}`;

  // Local Bangladesh mobile without the leading zero: 1[3-9]XXXXXXXX (10 digits).
  if (/^1[3-9]\d{8}$/.test(value)) return `+880${value}`;

  return null;
}

/** E.164: a leading +, a non-zero country digit, 8-15 digits total. */
export function isValidE164(value: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(value);
}

/** Masks the middle of a number for UI and logs: +8801712345678 -> +8801•••••678 */
export function maskPhone(phone: string | null | undefined): string {
  const value = String(phone || "");
  if (!value) return "—";
  if (value.length <= 6) return `${value.slice(0, 1)}•••`;
  const visiblePrefix = 5;
  const visibleSuffix = 3;
  return `${value.slice(0, visiblePrefix)}${"•".repeat(Math.max(3, value.length - visiblePrefix - visibleSuffix))}${value.slice(-visibleSuffix)}`;
}

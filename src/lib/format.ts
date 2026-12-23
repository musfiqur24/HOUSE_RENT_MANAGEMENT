/** Locale-aware formatting used by the UI and PDF templates. */
export function localeTag(locale: string) {
  return locale === "bn" ? "bn-BD" : "en-BD";
}

export function formatMoneyLocalized(minor: number, locale: string, currency = "BDT") {
  const amount = (minor || 0) / 100;
  try {
    // UI amounts use the Taka symbol instead of the "BDT" code.
    return `৳${new Intl.NumberFormat(localeTag(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}`;
  } catch {
    return `৳${amount.toFixed(2)}`;
  }
}

export function formatNumberLocalized(value: number, locale: string) {
  try {
    return new Intl.NumberFormat(localeTag(locale)).format(value);
  } catch {
    return String(value);
  }
}

export function formatDateLocalized(value: Date | string | undefined | null, locale: string, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(localeTag(locale), options).format(date);
}

export function formatMonthLabel(period: string, locale: string) {
  const [year, month] = period.split("-").map(Number);
  if (!year || !month) return period;
  const date = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat(localeTag(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export function formatDateTimeDhaka(value: Date | string | undefined, locale: string) {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat(localeTag(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(date);
}

export const LOCALES = ["en", "bn"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "bn";
}

/** Cookie-based locale (no URL prefix). See docs/i18n.md for the rationale. */
export function resolveLocale(cookieValue: string | undefined | null, userLocale?: string | null): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  if (isLocale(userLocale)) return userLocale;
  return DEFAULT_LOCALE;
}

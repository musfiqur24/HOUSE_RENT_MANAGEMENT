import en from "../../messages/en.json";
import bn from "../../messages/bn.json";

type Dictionary = Record<string, any>;
const MESSAGES: Record<string, Dictionary> = { en, bn };

function lookup(dictionary: Dictionary, key: string): unknown {
  return key.split(".").reduce<any>((value, part) => (value == null ? undefined : value[part]), dictionary);
}

/**
 * Lightweight translator for server-side PDF templates (no request context).
 * Uses the same messages/*.json files as next-intl and supports {simple} params.
 */
export function pdfTranslator(locale: string) {
  const dictionary = MESSAGES[locale === "bn" ? "bn" : "en"];
  return (key: string, params?: Record<string, string | number>) => {
    const message = lookup(dictionary, key) ?? lookup(MESSAGES.en, key) ?? key;
    if (typeof message !== "string") return key;
    return message.replace(/\{(\w+)\}/g, (match, name: string) => (params && params[name] !== undefined ? String(params[name]) : match));
  };
}

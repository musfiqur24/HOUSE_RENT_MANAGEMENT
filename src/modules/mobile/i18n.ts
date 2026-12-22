import { pdfTranslator } from "@/i18n/messages";

/** Renders a stored notification in the viewer's language on the server. */
export function localizeNotification(item: any, locale: string) {
  const t = pdfTranslator(locale);
  return {
    ...item,
    title: item.titleKey ? t(item.titleKey, item.params) : item.title,
    body: item.bodyKey ? t(item.bodyKey, item.params) : item.body,
  };
}

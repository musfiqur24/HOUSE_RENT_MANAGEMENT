import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import * as Localization from "expo-localization";
import en from "@/locales/en.json";
import bn from "@/locales/bn.json";
import { cache, STORAGE_KEYS } from "./storage";

const deviceLanguage = Localization.getLocales()[0]?.languageCode === "bn" ? "bn" : "en";

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, bn: { translation: bn } },
  lng: deviceLanguage,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Restores the saved language (called once at app start). */
export async function hydrateLanguage() {
  const saved = await cache.get<"en" | "bn">(STORAGE_KEYS.locale);
  if (saved && saved !== i18n.language) await i18n.changeLanguage(saved);
}

export async function setLanguage(locale: "en" | "bn") {
  await cache.set(STORAGE_KEYS.locale, locale);
  await i18n.changeLanguage(locale);
}

export default i18n;

import { Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { setLanguage } from "@/lib/i18n";
import { useAuthStore } from "@/lib/auth";
import { apiRequest } from "@/lib/apiClient";

/** Compact EN | বাং toggle. Persists locally and to User.locale when signed in. */
export function LanguageSwitcher({ onDark = false }: { onDark?: boolean }) {
  const { i18n } = useTranslation();
  const status = useAuthStore((state) => state.status);
  const current = i18n.language === "bn" ? "bn" : "en";

  const change = async (locale: "en" | "bn") => {
    if (locale === current) return;
    await setLanguage(locale);
    if (status === "signedIn") {
      try {
        await apiRequest("/api/mobile/v1/me/locale", { method: "POST", body: { locale } });
      } catch {
        // Language still applied locally; profile sync is best-effort.
      }
    }
  };

  const textColor = onDark ? "rgba(255,255,255,0.85)" : "#334155";
  const activeColor = onDark ? "#fff" : "#0f172a";
  return (
    <View accessibilityRole="toolbar" accessibilityLabel="Language" style={{ flexDirection: "row", alignItems: "center", borderRadius: 8, backgroundColor: onDark ? "rgba(255,255,255,0.12)" : "#eef2ef", paddingHorizontal: 2 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: current === "en" }} onPress={() => void change("en")} style={{ paddingHorizontal: 6, paddingVertical: 4 }}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: current === "en" ? activeColor : textColor }}>EN</Text>
      </Pressable>
      <Text style={{ color: textColor, opacity: 0.5 }}>|</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: current === "bn" }} onPress={() => void change("bn")} style={{ paddingHorizontal: 6, paddingVertical: 4 }}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: current === "bn" ? activeColor : textColor }}>বাং</Text>
      </Pressable>
    </View>
  );
}

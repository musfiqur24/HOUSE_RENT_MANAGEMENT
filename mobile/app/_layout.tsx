import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { QueryClient } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState, useCallback } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAuthStore } from "@/lib/auth";
import { hydrateLanguage } from "@/lib/i18n";
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";
import { authenticateBiometric, isBiometricEnabled } from "@/lib/biometrics";
import { registerForPush, useNotificationDeepLinks } from "@/lib/notifications";
import { mapWebLinkToMobileRoute } from "@/lib/deepLinking";
import { LockScreen } from "@/components/layout/LockScreen";
import { AppBlocked } from "@/components/layout/AppBlocked";
import { useAppConfig } from "@/features/config/hooks";
import { compareVersions } from "@/lib/version";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 30_000, gcTime: 24 * 60 * 60 * 1000 },
    mutations: { retry: 0 },
  },
});

// Read-only cache survives restarts; financial mutations are never queued offline.
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: "rent.queryCache" });

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 24 * 60 * 60 * 1000 }}>
            <RootNavigator />
            <StatusBar style="auto" />
          </PersistQueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const theme = useTheme();
  const router = useRouter();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const hydrate = useAuthStore((state) => state.hydrate);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [locked, setLocked] = useState(false);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);
  const appConfig = useAppConfig();
  const appVersion = Constants.expoConfig?.version || "1.0.0";

  useEffect(() => {
    void hydrate();
    void hydrateLanguage();
  }, [hydrate]);

  // Redirect on sign-out / forced password change.
  useEffect(() => {
    if (status === "signedOut") router.replace("/(auth)/login");
    else if (status === "signedIn" && user?.mustChangePassword) router.replace("/(auth)/change-password");
  }, [status, user?.mustChangePassword, router]);

  // Biometric convenience lock over an existing session.
  useEffect(() => {
    if (status !== "signedIn") return;
    let active = true;
    void isBiometricEnabled().then(async (enabled) => {
      if (!active || !enabled) return;
      setLocked(true);
      if (await authenticateBiometric()) setUnlockedFor(user?.id ?? null);
    });
    return () => {
      active = false;
    };
  }, [status, user?.id]);

  // Push registration and notification deep links.
  useEffect(() => {
    if (status === "signedIn") void registerForPush();
  }, [status]);
  const handleNotificationLink = useCallback(
    (link: string) => {
      const route = mapWebLinkToMobileRoute(link);
      if (route) router.push(route as never);
    },
    [router]
  );
  useNotificationDeepLinks(handleNotificationLink);

  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.background, gap: 12 }}>
        <ActivityIndicator color={theme.colors.primary} size="large" />
        <Text style={{ color: theme.colors.textMuted }}>Rent Portal</Text>
      </View>
    );
  }

  if (appConfig.data?.maintenanceMode) return <AppBlocked kind="maintenance" />;
  if (appConfig.data && compareVersions(appVersion, appConfig.data.minAppVersion) < 0) return <AppBlocked kind="update" />;

  if (locked && unlockedFor !== user?.id) {
    return (
      <LockScreen
        onUnlock={async () => {
          if (await authenticateBiometric()) setUnlockedFor(user?.id ?? null);
        }}
        onSignOut={async () => {
          setLocked(false);
          await clearSession();
        }}
      />
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

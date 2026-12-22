import { useEffect } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { apiRequest } from "./apiClient";
import { useAuthStore } from "./auth";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

/** Registers the Expo push token with the backend (best effort, never blocks startup). */
export async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Default",
      importance: AndroidImportance.MAX,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  try {
    const token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
    const { deviceId } = useAuthStore.getState();
    await apiRequest("/api/mobile/v1/devices", {
      method: "POST",
      body: { deviceId, platform: Platform.OS === "ios" ? "ios" : "android", pushToken: token },
    });
    return token;
  } catch (error) {
    console.warn("[push] registration skipped", error);
    return null;
  }
}

/** Handles taps from foreground, background and killed states. */
export function useNotificationDeepLinks(onLink: (link: string) => void) {
  useEffect(() => {
    const handle = (response: Notifications.NotificationResponse | null) => {
      const link = response?.notification.request.content.data?.link;
      if (typeof link === "string" && link) onLink(link);
    };
    void Notifications.getLastNotificationResponseAsync().then(handle);
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  }, [onLink]);
}

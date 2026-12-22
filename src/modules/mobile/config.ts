import { env } from "@/lib/env";
import { getSettings } from "@/modules/settings/service";

/** Public app bootstrap config consumed by the Expo app at launch. */
export async function getAppConfig() {
  const settings: any = await getSettings();
  return {
    minAppVersion: env.MOBILE_MIN_APP_VERSION,
    latestAppVersion: env.MOBILE_LATEST_APP_VERSION,
    maintenanceMode: String(env.MOBILE_MAINTENANCE_MODE || "").toLowerCase() === "true",
    currency: settings?.currency || "BDT",
    orgName: settings?.orgName || "Home Rental",
    defaultLocale: "en",
    supportedLocales: ["en", "bn"],
    deepLinkScheme: env.MOBILE_DEEP_LINK_SCHEME,
    serverTime: new Date().toISOString(),
    features: {
      tenantPayments: true,
      onlinePayments: true,
      manualClaims: true,
      pushNotifications: true,
      adminReports: true,
      maintenanceRequests: false,
    },
  };
}

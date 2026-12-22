import { apiRequest } from "@/lib/apiClient";

export type AppConfig = {
  minAppVersion: string;
  latestAppVersion: string;
  maintenanceMode: boolean;
  currency: string;
  orgName: string;
  defaultLocale: "en" | "bn";
  supportedLocales: string[];
  deepLinkScheme: string;
  serverTime: string;
  features: Record<string, boolean>;
};

export const configApi = {
  get: () => apiRequest<AppConfig>("/api/mobile/v1/app-config", { auth: false, timeoutMs: 8000 }),
};

import { Platform } from "react-native";
import { apiRequest } from "@/lib/apiClient";
import type { TokenResponse } from "@/types/api";

export const authApi = {
  login: (input: { identifier: string; password: string; deviceId: string }) =>
    apiRequest<TokenResponse>("/api/mobile/v1/auth/login", {
      method: "POST",
      auth: false,
      body: { ...input, platform: Platform.OS === "ios" ? "ios" : "android" },
    }),
  changePassword: (input: { currentPassword: string; newPassword: string; confirmPassword: string; deviceId: string }) =>
    apiRequest<TokenResponse>("/api/mobile/v1/auth/change-password", { method: "POST", body: input }),
  logout: (input: { refreshToken?: string; deviceId?: string }) =>
    apiRequest<{ ok: boolean }>("/api/mobile/v1/auth/logout", { method: "POST", body: input }),
  logoutAll: () => apiRequest<{ ok: boolean }>("/api/mobile/v1/auth/logout-all", { method: "POST" }),
};

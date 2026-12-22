import { useMutation } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth";
import { authApi } from "./api";
import type { ChangePasswordValues, LoginValues } from "./schemas";

export function useLogin() {
  const setSession = useAuthStore((state) => state.setSession);
  return useMutation({
    mutationFn: (values: LoginValues) => {
      const deviceId = useAuthStore.getState().deviceId;
      return authApi.login({ ...values, deviceId });
    },
    onSuccess: async (data) => {
      await setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
    },
  });
}

export function useChangePassword() {
  const setSession = useAuthStore((state) => state.setSession);
  return useMutation({
    mutationFn: (values: ChangePasswordValues) => {
      const deviceId = useAuthStore.getState().deviceId;
      return authApi.changePassword({ ...values, deviceId });
    },
    onSuccess: async (data) => {
      await setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
    },
  });
}

export function useLogout() {
  const clearSession = useAuthStore((state) => state.clearSession);
  return useMutation({
    mutationFn: async () => {
      const { refreshToken, deviceId } = useAuthStore.getState();
      try {
        await authApi.logout({ refreshToken: refreshToken || undefined, deviceId });
      } finally {
        await clearSession();
      }
    },
  });
}

export function useLogoutAll() {
  const clearSession = useAuthStore((state) => state.clearSession);
  return useMutation({
    mutationFn: async () => {
      try {
        await authApi.logoutAll();
      } finally {
        await clearSession();
      }
    },
  });
}

import { create } from "zustand";
import type { AuthUser } from "@/types/api";
import { cache, secure, STORAGE_KEYS } from "./storage";

type AuthStatus = "loading" | "signedOut" | "signedIn";

type AuthState = {
  status: AuthStatus;
  accessToken: string | null;
  refreshToken: string | null;
  deviceId: string;
  user: AuthUser | null;
  hydrate: () => Promise<void>;
  setSession: (session: { accessToken: string; refreshToken: string; user: AuthUser }) => Promise<void>;
  setTokens: (tokens: { accessToken: string; refreshToken: string }) => Promise<void>;
  setUser: (user: AuthUser) => Promise<void>;
  clearSession: () => Promise<void>;
};

function newDeviceId() {
  return `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Session state. Tokens are only in SecureStore; the user DTO and device id are
 * in AsyncStorage. `clearSession` is called by the API client on revoked/expired
 * sessions so every screen reacts immediately.
 */
export const useAuthStore = create<AuthState>((set, get) => ({
  status: "loading",
  accessToken: null,
  refreshToken: null,
  deviceId: "",
  user: null,

  hydrate: async () => {
    const [accessToken, refreshToken, storedDevice, user] = await Promise.all([
      secure.get(STORAGE_KEYS.accessToken),
      secure.get(STORAGE_KEYS.refreshToken),
      secure.get(STORAGE_KEYS.deviceId),
      cache.get<AuthUser>(STORAGE_KEYS.user),
    ]);
    let deviceId = storedDevice;
    if (!deviceId) {
      deviceId = newDeviceId();
      await secure.set(STORAGE_KEYS.deviceId, deviceId);
    }
    set({
      accessToken,
      refreshToken,
      deviceId,
      user,
      status: accessToken && refreshToken && user ? "signedIn" : "signedOut",
    });
  },

  setSession: async ({ accessToken, refreshToken, user }) => {
    await Promise.all([
      secure.set(STORAGE_KEYS.accessToken, accessToken),
      secure.set(STORAGE_KEYS.refreshToken, refreshToken),
      cache.set(STORAGE_KEYS.user, user),
    ]);
    set({ accessToken, refreshToken, user, status: "signedIn" });
  },

  setTokens: async ({ accessToken, refreshToken }) => {
    await Promise.all([
      secure.set(STORAGE_KEYS.accessToken, accessToken),
      secure.set(STORAGE_KEYS.refreshToken, refreshToken),
    ]);
    set({ accessToken, refreshToken });
  },

  setUser: async (user) => {
    await cache.set(STORAGE_KEYS.user, user);
    set({ user });
  },

  clearSession: async () => {
    await Promise.all([
      secure.remove(STORAGE_KEYS.accessToken),
      secure.remove(STORAGE_KEYS.refreshToken),
      cache.remove(STORAGE_KEYS.user),
    ]);
    set({ accessToken: null, refreshToken: null, user: null, status: "signedOut" });
    void get().deviceId;
  },
}));

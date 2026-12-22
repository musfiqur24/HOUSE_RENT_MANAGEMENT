import { useAuthStore } from "./auth";
import { env } from "./env";
import i18n from "./i18n";

export class ApiError extends Error {
  code: string;
  status: number;
  details?: { path: string; message: string }[];
  constructor(message: string, code = "INTERNAL_ERROR", status = 500, details?: { path: string; message: string }[]) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  retried?: boolean;
  timeoutMs?: number;
  headers?: Record<string, string>;
};

let refreshPromise: Promise<boolean> | null = null;

function requestId() {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Refresh is single-flight: concurrent 401s share one rotation. */
async function refreshSession(): Promise<boolean> {
  const { refreshToken, deviceId, setTokens, clearSession } = useAuthStore.getState();
  if (!refreshToken || !deviceId) {
    await clearSession();
    return false;
  }
  try {
    const response = await fetch(`${env.apiUrl}/api/mobile/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Request-Id": requestId() },
      body: JSON.stringify({ refreshToken, deviceId }),
    });
    if (!response.ok) {
      await clearSession();
      return false;
    }
    const json = await response.json();
    if (!json?.ok) {
      await clearSession();
      return false;
    }
    await setTokens({ accessToken: json.data.accessToken, refreshToken: json.data.refreshToken });
    return true;
  } catch {
    return false;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Typed API request with bearer auth, 401 refresh+retry, timeout and one network retry. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { accessToken } = useAuthStore.getState();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": i18n.language === "bn" ? "bn" : "en",
    "X-Request-Id": requestId(),
    ...options.headers,
  };
  if (accessToken && options.auth !== false) headers.Authorization = `Bearer ${accessToken}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${env.apiUrl}${path}`,
      {
        method: options.method || "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      },
      options.timeoutMs ?? 20_000
    );
  } catch {
    if (options.retried) throw new ApiError(i18n.t("errors.network"), "NETWORK", 0);
    return apiRequest<T>(path, { ...options, retried: true });
  }

  if (response.status === 401 && options.auth !== false && !options.retried) {
    refreshPromise = refreshPromise ?? refreshSession().finally(() => { refreshPromise = null; });
    const refreshed = await refreshPromise;
    if (refreshed) return apiRequest<T>(path, { ...options, retried: true });
  }

  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!response.ok || json?.ok === false) {
    const message = json?.error?.message || (response.status === 401 ? i18n.t("errors.unauthorized") : i18n.t("errors.generic"));
    throw new ApiError(message, json?.error?.code || `HTTP_${response.status}`, response.status, json?.error?.details);
  }
  if (json?.ok === true) return json.data as T;
  return json as T;
}

export type UploadFile = { uri: string; name: string; type: string };

/** Multipart upload (payment proof). Do not set Content-Type manually. */
export async function uploadFile<T>(path: string, file: UploadFile): Promise<T> {
  const { accessToken } = useAuthStore.getState();
  const form = new FormData();
  form.append("file", file as unknown as Blob);
  const response = await fetch(`${env.apiUrl}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-Language": i18n.language === "bn" ? "bn" : "en",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: form,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.ok === false) {
    throw new ApiError(json?.error?.message || i18n.t("errors.generic"), json?.error?.code || `HTTP_${response.status}`, response.status);
  }
  return json.data as T;
}

export function apiUrl(path: string) {
  return `${env.apiUrl}${path}`;
}

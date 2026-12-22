import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { pdfTranslator } from "@/i18n/messages";
import { requireMobileAuth, type MobileViewer } from "@/modules/mobile-auth/service";

export type MobileLocale = "en" | "bn";

export function mobileLocale(request: Request): MobileLocale {
  const header = (request.headers.get("accept-language") || "").toLowerCase();
  return header.startsWith("bn") || header.includes("bn-") ? "bn" : "en";
}

/** Consistent success envelope: { ok: true, data, meta? }. */
export function mobileOk<T>(data: T, meta?: unknown, status = 200) {
  return NextResponse.json({ ok: true, data, ...(meta !== undefined ? { meta } : {}) }, { status });
}

/** Consistent error envelope with Accept-Language aware messages. */
export function mobileError(error: unknown, locale: MobileLocale) {
  const t = pdfTranslator(locale);
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION",
          message: locale === "bn" ? t("errors.generic") : "Validation failed",
          details: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
        },
      },
      { status: 400 }
    );
  }
  if (error instanceof AppError) {
    const mapped: Record<string, string> = {
      UNAUTHORIZED: t("errors.unauthorized"),
      INVALID_TOKEN: t("errors.unauthorized"),
      SESSION_REVOKED: t("errors.unauthorized"),
      INVALID_REFRESH: t("errors.unauthorized"),
      REFRESH_REUSE: t("errors.unauthorized"),
      FORBIDDEN: t("errors.forbidden"),
      NOT_FOUND: t("errors.notFound"),
      RATE_LIMITED: t("errors.rateLimited"),
      INVALID_CREDENTIALS: t("errors.unauthorized"),
    };
    const message = locale === "bn" && mapped[error.code] ? mapped[error.code] : error.message;
    return NextResponse.json({ ok: false, error: { code: error.code, message } }, { status: error.status });
  }
  console.error("[mobile-api] unhandled error", error);
  return NextResponse.json({ ok: false, error: { code: "INTERNAL_ERROR", message: t("errors.generic") } }, { status: 500 });
}

/** Public mobile route (login/refresh/app-config): no bearer token required. */
export async function mobilePublicRoute(request: Request, handler: () => Promise<Response>) {
  const locale = mobileLocale(request);
  try {
    return await handler();
  } catch (error) {
    return mobileError(error, locale);
  }
}

/** Authenticated mobile route: bearer token, RBAC, tenancy checks. */
export async function mobileRoute(
  request: Request,
  handler: (viewer: MobileViewer) => Promise<Response>,
  options: { roles?: Array<"ADMIN" | "SUPER_ADMIN" | "TENANT">; allowMustChangePassword?: boolean } = {}
) {
  const locale = mobileLocale(request);
  try {
    const viewer = await requireMobileAuth(request, options);
    return await handler(viewer);
  } catch (error) {
    return mobileError(error, locale);
  }
}

/** Client IP for audit/rate-limit metadata. */
export function requestIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || undefined;
}

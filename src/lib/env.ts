import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/home_rental"),
  AUTH_SECRET: z.string().min(16).default("dev-secret-change-me-please-123456"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  ADMIN_EMAIL: z.string().email().default("superadmin@rentmanager.app"),
  ADMIN_PASSWORD: z.string().min(8).default("Admin@12345"),
  ADMIN_NAME: z.string().default("Super Admin"),
  SMS_PROVIDER: z.enum(["mock", "android"]).default("mock"),
  SMS_GATEWAY_URL: z.string().url().default("https://api.sms-gate.app/3rdparty/v1"),
  SMS_GATEWAY_USER: z.string().optional(),
  SMS_GATEWAY_PASS: z.string().optional(),
  SMS_WEBHOOK_SECRET: z.string().optional(),
  SMS_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(4),
  PAYMENT_PROVIDER: z.enum(["mock"]).default("mock"),
  CRON_SECRET: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().default("dev-webhook-secret"),
  SSLCOMMERZ_STORE_ID: z.string().optional(),
  SSLCOMMERZ_STORE_PASSWORD: z.string().optional(),
  // Chromium used for HTML-to-PDF (Bangla shaping). Defaults to installed Edge/Chrome.
  CHROMIUM_PATH: z.string().optional(),
  CHROMIUM_CHANNEL: z.string().optional(),
  PDF_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(120_000).default(30_000),
  // Public invoice/receipt link lifetime.
  INVOICE_LINK_EXPIRES_DAYS: z.coerce.number().int().min(1).max(3_650).default(90),
  // Mobile app configuration and push delivery.
  PUSH_PROVIDER: z.enum(["mock", "expo"]).default("mock"),
  MOBILE_MIN_APP_VERSION: z.string().default("1.0.0"),
  MOBILE_LATEST_APP_VERSION: z.string().default("1.0.0"),
  MOBILE_MAINTENANCE_MODE: z.string().optional(),
  MOBILE_DEEP_LINK_SCHEME: z.string().default("rentapp"),
  ANDROID_PACKAGE_NAME: z.string().default("com.homerental.app"),
  ANDROID_SHA256_CERT_FINGERPRINTS: z.string().optional(),
  IOS_BUNDLE_ID: z.string().default("com.homerental.app"),
  APPLE_TEAM_ID: z.string().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const parsed = envSchema.safeParse({
  MONGODB_URI: process.env.MONGODB_URI,
  AUTH_SECRET: process.env.AUTH_SECRET || undefined,
  APP_URL: process.env.APP_URL,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  ADMIN_NAME: process.env.ADMIN_NAME,
  SMS_PROVIDER: process.env.SMS_PROVIDER,
  SMS_GATEWAY_URL: process.env.SMS_GATEWAY_URL,
  SMS_GATEWAY_USER: process.env.SMS_GATEWAY_USER,
  SMS_GATEWAY_PASS: process.env.SMS_GATEWAY_PASS,
  SMS_WEBHOOK_SECRET: process.env.SMS_WEBHOOK_SECRET,
  SMS_MAX_ATTEMPTS: process.env.SMS_MAX_ATTEMPTS,
  PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
  CRON_SECRET: process.env.CRON_SECRET,
  PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET,
  SSLCOMMERZ_STORE_ID: process.env.SSLCOMMERZ_STORE_ID,
  SSLCOMMERZ_STORE_PASSWORD: process.env.SSLCOMMERZ_STORE_PASSWORD,
  CHROMIUM_PATH: process.env.CHROMIUM_PATH,
  CHROMIUM_CHANNEL: process.env.CHROMIUM_CHANNEL,
  PDF_TIMEOUT_MS: process.env.PDF_TIMEOUT_MS,
  INVOICE_LINK_EXPIRES_DAYS: process.env.INVOICE_LINK_EXPIRES_DAYS,
  PUSH_PROVIDER: process.env.PUSH_PROVIDER,
  MOBILE_MIN_APP_VERSION: process.env.MOBILE_MIN_APP_VERSION,
  MOBILE_LATEST_APP_VERSION: process.env.MOBILE_LATEST_APP_VERSION,
  MOBILE_MAINTENANCE_MODE: process.env.MOBILE_MAINTENANCE_MODE,
  MOBILE_DEEP_LINK_SCHEME: process.env.MOBILE_DEEP_LINK_SCHEME,
  ANDROID_PACKAGE_NAME: process.env.ANDROID_PACKAGE_NAME,
  ANDROID_SHA256_CERT_FINGERPRINTS: process.env.ANDROID_SHA256_CERT_FINGERPRINTS,
  IOS_BUNDLE_ID: process.env.IOS_BUNDLE_ID,
  APPLE_TEAM_ID: process.env.APPLE_TEAM_ID,
  NODE_ENV: process.env.NODE_ENV,
});

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment variables");
}

export const env = parsed.data;

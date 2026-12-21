import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/home_rental"),
  AUTH_SECRET: z.string().min(16).default("dev-secret-change-me-please-123456"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SEED_ADMIN_PHONE: z.string().default("01700000000"),
  SEED_ADMIN_PASSWORD: z.string().min(8).default("Admin@12345"),
  SEED_ADMIN_NAME: z.string().default("Super Admin"),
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
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const parsed = envSchema.safeParse({
  MONGODB_URI: process.env.MONGODB_URI,
  AUTH_SECRET: process.env.AUTH_SECRET || undefined,
  APP_URL: process.env.APP_URL,
  SEED_ADMIN_PHONE: process.env.SEED_ADMIN_PHONE,
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD,
  SEED_ADMIN_NAME: process.env.SEED_ADMIN_NAME,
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
  NODE_ENV: process.env.NODE_ENV,
});

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment variables");
}

export const env = parsed.data;

import { z } from "zod";

const deviceId = z.string().trim().min(8, "deviceId is required").max(200);
const platform = z.enum(["android", "ios", "web"]).default("android");
const locale = z.enum(["en", "bn"]).optional();

export const mobileLoginSchema = z.object({
  identifier: z.string().trim().min(3),
  password: z.string().min(1),
  deviceId,
  platform,
  appVersion: z.string().max(40).optional(),
  locale,
});

export const mobileRefreshSchema = z.object({
  refreshToken: z.string().min(20),
  deviceId,
});

export const mobileLogoutSchema = z.object({
  refreshToken: z.string().min(20).optional(),
  deviceId: deviceId.optional(),
});

export const mobileChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
    confirmPassword: z.string().min(8),
    deviceId,
    platform: platform.optional(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const mobileDeviceSchema = z.object({
  deviceId,
  platform,
  pushToken: z.string().max(500).optional(),
  appVersion: z.string().max(40).optional(),
  locale,
});

export type MobileLoginInput = z.infer<typeof mobileLoginSchema>;

import { z } from "zod";

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Email, phone or apartment ID is required").max(120, "Email, phone or apartment ID is too long"),
  password: z.string().min(1, "Password is required").max(72, "Password is too long"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(72),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(72),
  confirmPassword: z.string().min(8).max(72),
}).refine((v) => v.newPassword === v.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

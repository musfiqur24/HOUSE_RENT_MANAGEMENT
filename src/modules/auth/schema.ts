import { z } from "zod";

export const loginSchema = z.object({
  phone: z.string().trim().min(8, "Phone is required"),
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

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

import { z } from "zod";

export const createAdminSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  phone: z.string().trim().min(6, "Phone number is required"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  password: z.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long"),
});

export const resetAdminPasswordSchema = z.object({
  adminId: z.string().min(1),
  password: z.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long"),
});

export const adminStatusSchema = z.object({
  adminId: z.string().min(1),
  isActive: z.enum(["true", "false"]),
});

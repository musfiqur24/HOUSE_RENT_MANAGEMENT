import { z } from "zod";

export const announcementSchema = z.object({
  title: z.string().trim().min(2),
  body: z.string().trim().min(1),
  targetType: z.enum(["ALL", "BUILDING", "FLOOR", "APARTMENTS"]).default("ALL"),
  targetIds: z.string().optional().or(z.literal("")),
  publishAt: z.string().optional().or(z.literal("")),
  expiresAt: z.string().optional().or(z.literal("")),
  sendSms: z.string().optional(),
});

export const smsSchema = z.object({
  scope: z.enum(["SINGLE", "APARTMENT", "FLOOR", "BUILDING", "ALL"]),
  phone: z.string().optional().or(z.literal("")),
  targetId: z.string().optional().or(z.literal("")),
  body: z.string().trim().min(1),
});

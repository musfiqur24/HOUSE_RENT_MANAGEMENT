import { z } from "zod";
import { SMS_STATUSES } from "./model";

export const smsSettingsSchema = z.object({
  enabled: z.boolean(),
  template: z.string().trim().min(1, "Template is required").max(1000),
  offlineWarningHours: z.coerce.number().int().min(1).max(720).default(24),
});

export const testSmsSchema = z.object({
  phone: z.string().trim().min(1, "Phone number is required"),
  body: z.string().trim().max(500).optional().or(z.literal("")),
});

export const smsLogFilterSchema = z.object({
  status: z.enum(SMS_STATUSES).optional().or(z.literal("")),
  relatedType: z.string().trim().max(40).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  from: z.string().trim().optional().or(z.literal("")),
  to: z.string().trim().optional().or(z.literal("")),
});

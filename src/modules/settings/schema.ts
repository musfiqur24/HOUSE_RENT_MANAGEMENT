import { z } from "zod";

export const settingsSchema = z.object({
  orgName: z.string().trim().min(2),
  currency: z.string().trim().min(3).max(4),
  timezone: z.string().trim().min(3),
  billingDay: z.coerce.number().int().min(1).max(28),
  dueDay: z.coerce.number().int().min(1).max(28),
  lateFeePercent: z.coerce.number().min(0).max(100).default(0),
  graceDays: z.coerce.number().int().min(0).max(60).default(0),
  utilityCatalog: z.string().optional().or(z.literal("")),
  templateReminder: z.string().optional().or(z.literal("")),
  templateReceived: z.string().optional().or(z.literal("")),
  templateOverdue: z.string().optional().or(z.literal("")),
});

export const chargeTypeSchema = z.object({
  key: z.string().trim().max(40).optional().or(z.literal("")),
  name: z.string().trim().min(1, "Name is required").max(60),
  kind: z.enum(["FIXED", "VARIABLE"]).default("FIXED"),
  amount: z.coerce.number().min(0, "Amount cannot be negative").optional(), // major units; absent when hidden
});

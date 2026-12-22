import { z } from "zod";

export const adminPaymentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(["PENDING_CONFIRMATION", "CONFIRMED", "REJECTED", "REVERSED"]).optional(),
  tenancyId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
});

export const adminRecordPaymentSchema = z.object({
  tenancyId: z.string().regex(/^[a-f\d]{24}$/i),
  amount: z.coerce.number().positive(),
  method: z.enum(["CASH", "BANK", "MOBILE_WALLET", "ONLINE"]),
  reference: z.string().trim().max(120).optional(),
  paidAt: z.string().optional(),
  invoiceId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  note: z.string().trim().max(500).optional(),
  allocations: z
    .array(z.object({ invoiceId: z.string().regex(/^[a-f\d]{24}$/i), amount: z.coerce.number().positive() }))
    .max(36)
    .optional(),
});

export const adminApproveSchema = z.object({
  allocations: z
    .array(z.object({ invoiceId: z.string().regex(/^[a-f\d]{24}$/i), amount: z.coerce.number().positive() }))
    .max(36)
    .optional(),
});

export const adminRejectSchema = z.object({ reason: z.string().trim().max(300).optional() });

export const adminListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().trim().max(80).optional(),
  buildingId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
});

export const adminAnnouncementSchema = z.object({
  titleEn: z.string().trim().min(2),
  titleBn: z.string().trim().optional().or(z.literal("")),
  bodyEn: z.string().trim().min(1),
  bodyBn: z.string().trim().optional().or(z.literal("")),
  targetType: z.enum(["ALL", "BUILDING", "FLOOR", "APARTMENTS"]).default("ALL"),
  targetIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(200).default([]),
  publishAt: z.string().optional(),
  expiresAt: z.string().optional(),
  sendSms: z.boolean().default(false),
});

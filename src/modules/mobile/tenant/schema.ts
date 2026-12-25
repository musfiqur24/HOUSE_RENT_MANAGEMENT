import { z } from "zod";

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const invoiceListSchema = paginationSchema.extend({
  status: z.enum(["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"]).optional(),
});

export const statementQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  type: z.enum(["INVOICE", "PAYMENT", "ADJUSTMENT", "CREDIT_APPLIED", "REVERSAL"]).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  occupation: z.string().trim().max(120).optional().or(z.literal("")),
  familyMembers: z.coerce.number().int().min(0).max(50).optional(),
  emergencyName: z.string().trim().max(120).optional().or(z.literal("")),
  emergencyPhone: z.string().trim().max(30).optional().or(z.literal("")),
  emergencyRelation: z.string().trim().max(60).optional().or(z.literal("")),
});

export const tenantPaymentSchema = z.object({
  mode: z.enum(["ONLINE", "CLAIM"]),
  amount: z.coerce.number().positive().max(10_000_000),
  method: z.enum(["CASH", "BANK", "MOBILE_WALLET", "ONLINE"]).default("MOBILE_WALLET"),
  invoiceId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  transactionId: z.string().trim().min(3).max(120).optional(),
  paidAt: z.string().trim().max(40).optional(),
  note: z.string().trim().max(500).optional(),
  proofUrl: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(100),
});

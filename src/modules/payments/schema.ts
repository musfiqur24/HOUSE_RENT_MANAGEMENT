import { z } from "zod";

export const manualPaymentSchema = z.object({
  tenancyId: z.string().min(1),
  amount: z.coerce.number().positive(),
  method: z.enum(["CASH", "BANK", "MOBILE_WALLET", "ONLINE"]),
  reference: z.string().trim().optional().or(z.literal("")),
  paidAt: z.string().optional().or(z.literal("")),
  invoiceId: z.string().optional().or(z.literal("")),
  note: z.string().trim().optional().or(z.literal("")),
  idempotencyKey: z.string().trim().max(100).optional().or(z.literal("")),
});

export const claimPaymentSchema = z.object({
  amount: z.coerce.number().positive(),
  method: z.enum(["CASH", "BANK", "MOBILE_WALLET", "ONLINE"]),
  transactionId: z.string().trim().min(3, "Transaction ID is required"),
  note: z.string().trim().optional().or(z.literal("")),
});

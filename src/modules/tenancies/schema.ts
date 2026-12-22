import { z } from "zod";

export const tenantProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required"),
  phone: z.string().trim().min(8, "Phone is required"),
  email: z.string().trim().email().optional().or(z.literal("")),
  nationalId: z.string().trim().optional().or(z.literal("")),
  address: z.string().trim().optional().or(z.literal("")),
  occupation: z.string().trim().optional().or(z.literal("")),
  familyMembers: z.coerce.number().int().min(0).default(1),
  emergencyName: z.string().trim().optional().or(z.literal("")),
  emergencyPhone: z.string().trim().optional().or(z.literal("")),
  emergencyRelation: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().optional().or(z.literal("")),
});

export const assignTenancySchema = tenantProfileSchema.extend({
  apartmentId: z.string().min(1, "Apartment is required"),
  startDate: z.string().min(1, "Start date is required"),
  leaseEndDate: z.string().optional().or(z.literal("")),
  monthlyRent: z.coerce.number().min(0),
  deposit: z.coerce.number().min(0).default(0),
  billingDay: z.coerce.number().int().min(1).max(28).default(1),
  dueDay: z.coerce.number().int().min(1).max(28).default(10),
  charges: z.string().optional().or(z.literal("")),
  sendSms: z.string().optional(),
});

export const endTenancySchema = z.object({
  tenancyId: z.string().min(1),
  endDate: z.string().min(1),
  endReason: z.string().trim().optional().or(z.literal("")),
  depositRefund: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
});

export const updateLeaseSchema = z.object({
  tenancyId: z.string().min(1),
  monthlyRent: z.coerce.number().min(0),
  effectiveFrom: z.string().min(1),
  note: z.string().trim().optional().or(z.literal("")),
});

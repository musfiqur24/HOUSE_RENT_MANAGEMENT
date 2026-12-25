import { z } from "zod";
import { MAX_TENANT_DOCUMENTS } from "./document-upload";

export const tenancyDocumentSchema = z.object({
  url: z.string().min(1),
  name: z.string().min(1),
  type: z.string().optional(),
  size: z.coerce.number().min(0).optional(),
});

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

export const updateTenantProfileSchema = tenantProfileSchema.extend({
  tenancyId: z.string().min(1, "Tenancy is required"),
});

export const assignTenancySchema = tenantProfileSchema.extend({
  apartmentId: z.string().min(1, "Apartment is required"),
  startDate: z.string().min(1, "Start date is required"),
  leaseEndDate: z.string().optional().or(z.literal("")),
  // Optional: the apartment's House Rent charge is the source of truth.
  monthlyRent: z.coerce.number().min(0).optional(),
  deposit: z.coerce.number().min(0).default(0),
  billingDay: z.coerce.number().int().min(1).max(28).default(1),
  dueDay: z.coerce.number().int().min(1).max(28).default(10),
  // New structured form: selected charge types with their amounts. The legacy
  // "Name:Amount,..." string is still accepted for old callers.
  charges: z
    .union([
      z.string(),
      z.array(
        z.object({
          key: z.string().trim().min(1),
          name: z.string().trim().min(1),
          type: z.enum(["FIXED", "VARIABLE"]).default("FIXED"),
          amount: z.coerce.number().min(0).default(0),
        })
      ),
    ])
    .optional(),
  document: tenancyDocumentSchema.optional(),
  documents: z.array(tenancyDocumentSchema).max(MAX_TENANT_DOCUMENTS).optional(),
  sendSms: z.string().optional(),
});

export const endTenancySchema = z.object({
  tenancyId: z.string().min(1),
  endDate: z.string().min(1),
  endReason: z.string().trim().optional().or(z.literal("")),
  depositRefund: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
});

export const updateChargesSchema = z.object({
  tenancyId: z.string().min(1),
  effectiveMonth: z.string().regex(/^\d{4}-\d{2}$/, "Choose the effective month"),
  charges: z.array(
    z.object({
      key: z.string().trim().min(1),
      name: z.string().trim().min(1),
      type: z.enum(["FIXED", "VARIABLE"]).default("FIXED"),
      amount: z.coerce.number().min(0),
    })
  ),
  note: z.string().trim().optional().or(z.literal("")),
});

export const updateLeaseSchema = z.object({
  tenancyId: z.string().min(1),
  mode: z.enum(["FIXED", "PERCENT"]).default("FIXED"),
  // Signed: positive raises the rent, negative lowers it.
  value: z.coerce.number(),
  effectiveMonth: z.string().regex(/^\d{4}-\d{2}$/, "Choose the effective month"),
  note: z.string().trim().optional().or(z.literal("")),
});

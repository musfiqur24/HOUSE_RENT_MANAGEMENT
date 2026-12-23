import { z } from "zod";

export const buildingSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  address: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().optional().or(z.literal("")),
});

export const floorSchema = z.object({
  buildingId: z.string().min(1),
  label: z.string().trim().min(1, "Floor label is required"),
  order: z.coerce.number().int().default(0),
  // Apartments the floor should hold; creation generates them and edits reconcile.
  apartmentCount: z.coerce.number().int().min(0).max(500).default(0),
});

export const apartmentSchema = z.object({
  buildingId: z.string().min(1),
  floorId: z.string().min(1),
  unitCode: z.string().trim().min(1, "Unit code is required"),
  bedrooms: z.coerce.number().int().min(0).default(1),
  bathrooms: z.coerce.number().int().min(0).default(1),
  diningRooms: z.coerce.number().int().min(0).default(0),
  drawingRooms: z.coerce.number().int().min(0).default(0),
  barandas: z.coerce.number().int().min(0).default(0),
  kitchens: z.coerce.number().int().min(0).default(0),
  sizeSqft: z.coerce.number().min(0).optional(),
  defaultRent: z.coerce.number().min(0).default(0),
  notes: z.string().trim().optional().or(z.literal("")),
});

export const apartmentUpdateSchema = z.object({
  bedrooms: z.coerce.number().int().min(0).default(1),
  bathrooms: z.coerce.number().int().min(0).default(1),
  diningRooms: z.coerce.number().int().min(0).default(0),
  drawingRooms: z.coerce.number().int().min(0).default(0),
  barandas: z.coerce.number().int().min(0).default(0),
  kitchens: z.coerce.number().int().min(0).default(0),
});

export const apartmentAccessSchema = z.object({
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

export const bulkGenerateSchema = z.object({
  buildingId: z.string().min(1),
  floorId: z.string().min(1),
  count: z.coerce.number().int().min(1).max(50),
  startNumber: z.coerce.number().int().min(1).default(1),
  defaultRent: z.coerce.number().min(0).default(0),
  bedrooms: z.coerce.number().int().min(0).default(1),
  bathrooms: z.coerce.number().int().min(0).default(1),
});

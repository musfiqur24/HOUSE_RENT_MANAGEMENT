import { z } from "zod";

export const maintenancePhotoSchema = z.object({
  url: z.string().trim().min(1).max(500),
  name: z.string().trim().max(255).optional(),
  type: z.string().trim().max(100).optional(),
  size: z.coerce.number().int().min(0).optional(),
});

export const createMaintenanceSchema = z.object({
  title: z.string().trim().min(3, "Title is required").max(120),
  description: z.string().trim().min(5, "Description is required").max(2000),
  photos: z.array(maintenancePhotoSchema).max(5).default([]),
});

export const maintenanceReplySchema = z.object({
  body: z.string().trim().min(1, "Reply is required").max(2000),
});

export const MAINTENANCE_STATUS_VALUES = ["PENDING", "APPROVED", "ONGOING", "COMPLETED"] as const;
export const maintenanceStatusSchema = z.object({
  status: z.enum(MAINTENANCE_STATUS_VALUES),
});

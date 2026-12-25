import { Schema, model, models } from "mongoose";

export const MAINTENANCE_STATUSES = ["PENDING", "APPROVED", "ONGOING", "COMPLETED"] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

const photoEntrySchema = new Schema(
  {
    url: { type: String, required: true },
    name: String,
    type: String,
    size: Number,
  },
  { _id: false }
);

const replyEntrySchema = new Schema({
  authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  authorRole: { type: String, enum: ["TENANT", "ADMIN", "SUPER_ADMIN"], required: true },
  body: { type: String, required: true, trim: true },
  at: { type: Date, default: Date.now },
});

const maintenanceRequestSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", required: true, index: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: "Apartment", required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    photos: { type: [photoEntrySchema], default: [] },
    status: { type: String, enum: MAINTENANCE_STATUSES, default: "PENDING", index: true },
    replies: { type: [replyEntrySchema], default: [] },
    acknowledgedAt: { type: Date },
    acknowledgedBy: { type: Schema.Types.ObjectId, ref: "User" },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

maintenanceRequestSchema.index({ ownerId: 1, status: 1, createdAt: -1 });

export const MaintenanceRequestModel = models.MaintenanceRequest || model("MaintenanceRequest", maintenanceRequestSchema);

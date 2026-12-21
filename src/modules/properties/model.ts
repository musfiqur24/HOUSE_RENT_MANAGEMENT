import { Schema, model, models } from "mongoose";

const buildingSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    notes: { type: String, trim: true },
    imageUrl: { type: String },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const floorSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    buildingId: { type: Schema.Types.ObjectId, ref: "Building", required: true, index: true },
    label: { type: String, required: true, trim: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);
floorSchema.index({ buildingId: 1, label: 1 }, { unique: true });

const apartmentSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    buildingId: { type: Schema.Types.ObjectId, ref: "Building", required: true, index: true },
    floorId: { type: Schema.Types.ObjectId, ref: "Floor", required: true, index: true },
    unitCode: { type: String, required: true, trim: true },
    bedrooms: { type: Number, default: 1 },
    bathrooms: { type: Number, default: 1 },
    sizeSqft: { type: Number },
    defaultRent: { type: Number, default: 0 }, // minor units
    status: { type: String, enum: ["VACANT", "OCCUPIED", "MAINTENANCE"], default: "VACANT", index: true },
    notes: { type: String },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);
apartmentSchema.index({ buildingId: 1, unitCode: 1 }, { unique: true });

export const BuildingModel = models.Building || model("Building", buildingSchema);
export const FloorModel = models.Floor || model("Floor", floorSchema);
export const ApartmentModel = models.Apartment || model("Apartment", apartmentSchema);

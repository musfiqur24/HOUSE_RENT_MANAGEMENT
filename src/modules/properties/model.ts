import { Schema, model, models, deleteModel } from "mongoose";

/**
 * In development HMR keeps old models in the registry. Rebuild one when the
 * schema has gained paths, so edits apply without restarting the dev server.
 */
function compileModel(name: string, schema: Schema) {
  const cached = models[name];
  if (cached && process.env.NODE_ENV !== "production" && Object.keys(schema.paths).some((path) => !cached.schema.paths[path])) {
    deleteModel(name);
  }
  return models[name] || model(name, schema);
}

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
    // Maximum apartments this floor may hold. Absent on older floors (unlimited).
    apartmentCapacity: { type: Number, min: 0 },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);
floorSchema.index({ buildingId: 1, label: 1 }, { unique: true });

const chargeEntrySchema = new Schema(
  { key: String, name: { type: String, required: true }, amount: { type: Number, default: 0 }, type: { type: String, enum: ["FIXED", "VARIABLE"], default: "FIXED" } },
  { _id: false }
);

const apartmentSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    buildingId: { type: Schema.Types.ObjectId, ref: "Building", required: true, index: true },
    floorId: { type: Schema.Types.ObjectId, ref: "Floor", required: true, index: true },
    unitCode: { type: String, required: true, trim: true },
    bedrooms: { type: Number, default: 1 },
    bathrooms: { type: Number, default: 1 },
    diningRooms: { type: Number, default: 0 },
    drawingRooms: { type: Number, default: 0 },
    barandas: { type: Number, default: 0 },
    kitchens: { type: Number, default: 0 },
    sizeSqft: { type: Number },
    defaultRent: { type: Number, default: 0 }, // minor units
    status: { type: String, enum: ["VACANT", "OCCUPIED", "MAINTENANCE"], default: "VACANT", index: true },
    notes: { type: String },
    // Recurring charges carried over to a tenancy when a tenant is assigned.
    chargeTemplate: { type: [chargeEntrySchema], default: [] },
    // Portal login: fixed id (floor_unit code), bcrypt hash for auth, encrypted copy for the admin to read.
    accessId: { type: String, trim: true },
    accessPasswordHash: { type: String },
    accessPasswordEnc: { type: String },
    accessUpdatedAt: { type: Date },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);
apartmentSchema.index({ buildingId: 1, unitCode: 1 }, { unique: true });
apartmentSchema.index({ accessId: 1 });

export const BuildingModel = compileModel("Building", buildingSchema);
export const FloorModel = compileModel("Floor", floorSchema);
export const ApartmentModel = compileModel("Apartment", apartmentSchema);

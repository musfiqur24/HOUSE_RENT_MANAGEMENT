import { Schema, model, models } from "mongoose";

const tenantProfileSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    nationalId: { type: String, trim: true },
    photoUrl: { type: String },
    documents: { type: [String], default: [] },
    address: { type: String },
    emergencyContact: {
      name: { type: String },
      phone: { type: String },
      relation: { type: String },
    },
    occupation: { type: String },
    familyMembers: { type: Number, default: 1 },
    notes: { type: String },
  },
  { timestamps: true }
);

const chargeEntrySchema = new Schema(
  { key: String, name: { type: String, required: true }, amount: { type: Number, default: 0 }, type: { type: String, enum: ["FIXED", "VARIABLE"], default: "FIXED" } },
  { _id: false }
);

// A dated snapshot of the recurring charges, applied to invoices from effectiveFrom onward.
const chargeChangeSchema = new Schema(
  {
    charges: { type: [chargeEntrySchema], default: [] },
    effectiveFrom: Date,
    changedBy: { type: Schema.Types.ObjectId, ref: "User" },
    changedAt: Date,
    note: String,
  },
  { _id: false }
);

const tenancyDocumentSchema = new Schema(
  {
    url: { type: String, required: true },
    name: { type: String, required: true },
    type: String,
    size: Number,
    uploadedAt: Date,
  },
  { _id: false }
);

const tenancySchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: "Apartment", required: true, index: true },
    tenantProfileId: { type: Schema.Types.ObjectId, ref: "TenantProfile", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    leaseEndDate: { type: Date, index: true },
    status: { type: String, enum: ["ACTIVE", "ENDED"], default: "ACTIVE", index: true },
    monthlyRent: { type: Number, required: true }, // minor units
    baseRent: { type: Number }, // original rent for historical months
    deposit: { type: Number, default: 0 },
    chargeTemplate: {
      type: [chargeEntrySchema],
      default: [],
    },
    chargeHistory: { type: [chargeChangeSchema], default: [] },
    billingDay: { type: Number, default: 1 },
    dueDay: { type: Number, default: 10 },
    lateFeeRule: { type: Schema.Types.Mixed },
    rentHistory: {
      type: [
        {
          amount: Number,
          effectiveFrom: Date,
          note: String,
          oldAmount: Number,
          newAmount: Number,
          mode: String,
          changedBy: { type: Schema.Types.ObjectId, ref: "User" },
          changedAt: Date,
        },
      ],
      default: [],
    },
    documents: { type: [tenancyDocumentSchema], default: [] },
    // Legacy single-document field kept for existing records and older clients.
    document: { url: String, name: String, type: String, size: Number, uploadedAt: Date },
    endReason: { type: String },
    settlement: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

// Enforce at most one ACTIVE tenancy per apartment.
tenancySchema.index(
  { apartmentId: 1 },
  { unique: true, partialFilterExpression: { status: "ACTIVE" }, name: "one_active_tenancy_per_apartment" }
);
// A tenant account can only be active in one tenancy (prevents cross-workspace hijack).
tenancySchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: "ACTIVE" }, name: "one_active_tenancy_per_user" }
);
tenancySchema.index({ tenantProfileId: 1, status: 1 });

export const TenantProfileModel = models.TenantProfile || model("TenantProfile", tenantProfileSchema);
export const TenancyModel = models.Tenancy || model("Tenancy", tenancySchema);

import { Schema, model, models, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    role: { type: String, enum: ["ADMIN", "SUPER_ADMIN", "TENANT"], required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    mustChangePassword: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    tenantProfileId: { type: Schema.Types.ObjectId, ref: "TenantProfile" },
    activeTenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy" },
  },
  { timestamps: true }
);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: unknown };
export const UserModel = models.User || model("User", userSchema);

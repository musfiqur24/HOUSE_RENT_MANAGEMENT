import { Schema, model, models, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    role: { type: String, enum: ["ADMIN", "SUPER_ADMIN", "TENANT"], required: true, index: true },
    name: { type: String, required: true, trim: true },
    // Admins and tenants sign in with phone; the super admin signs in with email.
    phone: { type: String, trim: true, unique: true, sparse: true },
    email: { type: String, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    mustChangePassword: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    // For ADMIN accounts: the super admin who provisioned the workspace.
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    tenantProfileId: { type: Schema.Types.ObjectId, ref: "TenantProfile" },
    activeTenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy" },
    // UI language preference (en | bn). Also mirrored in the NEXT_LOCALE cookie.
    locale: { type: String, enum: ["en", "bn"], default: "en" },
    notificationPrefs: {
      mutedTypes: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

// Email sign-in is reserved for the platform owner, so only that role needs a unique email.
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { role: "SUPER_ADMIN", email: { $type: "string" } }, name: "unique_super_admin_email" }
);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: unknown };
export const UserModel = models.User || model("User", userSchema);

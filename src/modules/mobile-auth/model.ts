import { Schema, model, models } from "mongoose";

/** One row per signed-in mobile device. Push tokens are cleared on logout. */
const deviceSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    deviceId: { type: String, required: true },
    platform: { type: String, enum: ["android", "ios", "web"], default: "android" },
    pushToken: { type: String },
    appVersion: { type: String },
    locale: { type: String, enum: ["en", "bn"], default: "en" },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
deviceSchema.index({ userId: 1, deviceId: 1 }, { unique: true, name: "unique_user_device" });
deviceSchema.index({ pushToken: 1 }, { partialFilterExpression: { pushToken: { $type: "string" } } });

/**
 * Rotating refresh tokens. Only the SHA-256 hash is stored. `familyId` groups
 * one login chain: presenting an already-rotated token revokes the whole family
 * (reuse detection).
 */
const mobileRefreshTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    deviceId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedByHash: { type: String },
    reuseDetectedAt: { type: Date },
    lastUsedAt: { type: Date },
    createdByIp: { type: String },
  },
  { timestamps: true }
);
mobileRefreshTokenSchema.index({ userId: 1, familyId: 1 });
mobileRefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/**
 * Idempotency ledger for mobile POSTs (payments, claims). The key is scoped to
 * the user so a retry returns the original response instead of double-charging.
 */
const mobileIdempotencySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    key: { type: String, required: true },
    endpoint: { type: String, required: true },
    status: { type: String, enum: ["PENDING", "COMPLETED", "FAILED"], default: "PENDING" },
    response: { type: Schema.Types.Mixed },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);
mobileIdempotencySchema.index({ userId: 1, key: 1 }, { unique: true });
mobileIdempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DeviceModel = models.Device || model("Device", deviceSchema);
export const MobileRefreshTokenModel = models.MobileRefreshToken || model("MobileRefreshToken", mobileRefreshTokenSchema);
export const MobileIdempotencyModel = models.MobileIdempotency || model("MobileIdempotency", mobileIdempotencySchema);

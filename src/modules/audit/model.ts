import { Schema, model, models } from "mongoose";

const auditLogSchema = new Schema(
  {
    // Admin workspace the entry belongs to. Absent for platform-level entries.
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    ip: { type: String },
    userAgent: { type: String },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1 });

export const AuditLogModel = models.AuditLog || model("AuditLog", auditLogSchema);

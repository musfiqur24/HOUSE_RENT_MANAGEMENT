import { Schema, model, models } from "mongoose";

export const LEDGER_ENTRY_TYPES = ["INVOICE", "PAYMENT", "ADJUSTMENT", "CREDIT_APPLIED", "REVERSAL"] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

/**
 * Append-only statement line for one tenancy.
 * `runningBalance` = previous runningBalance + debit - credit (positive = tenant owes).
 * Entries are never updated or deleted; corrections are REVERSAL rows.
 */
const ledgerEntrySchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", required: true, index: true },
    date: { type: Date, default: Date.now },
    type: { type: String, enum: LEDGER_ENTRY_TYPES, required: true },
    debit: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    runningBalance: { type: Number, required: true },
    // Informational amount for zero-net rows (credit applied to an invoice).
    amount: { type: Number, default: 0 },
    refType: { type: String },
    refId: { type: String },
    note: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    idempotencyKey: { type: String },
  },
  { timestamps: true }
);

ledgerEntrySchema.index({ tenancyId: 1, date: 1, createdAt: 1 });
ledgerEntrySchema.index({ tenancyId: 1, type: 1, date: 1 });
ledgerEntrySchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } }, name: "unique_ledger_idempotency" }
);

/**
 * Per-tenancy write lock/sequence. Writers bump this document inside their
 * transaction before reading the latest balance, which serializes concurrent
 * ledger posts on the same tenancy (Mongo retries the transaction on conflict).
 */
const ledgerSequenceSchema = new Schema(
  {
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", required: true, unique: true },
    seq: { type: Number, default: 0 },
    // Lease used only when MongoDB transactions are unavailable (development).
    lockedUntil: { type: Date },
    lockOwner: { type: String },
  },
  { timestamps: true }
);

export const LedgerEntryModel = models.LedgerEntry || model("LedgerEntry", ledgerEntrySchema);
export const LedgerSequenceModel = models.LedgerSequence || model("LedgerSequence", ledgerSequenceSchema);

import { Schema, model, models } from "mongoose";

const counterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

/**
 * One row per invoice settled (or part-settled) by a payment, or by held
 * tenant credit. Rows are never deleted: a correction sets `reversedAt`.
 */
const paymentAllocationSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", required: true, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", index: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    source: { type: String, enum: ["PAYMENT", "CREDIT"], default: "PAYMENT" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    reversedAt: { type: Date },
    reversedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reversalReason: { type: String },
    // Index-friendly mirror of `reversedAt` (partial indexes cannot use $exists).
    isReversed: { type: Boolean, default: false },
  },
  { timestamps: true }
);
paymentAllocationSchema.index({ paymentId: 1, invoiceId: 1, reversedAt: 1 });
paymentAllocationSchema.index({ tenancyId: 1, invoiceId: 1, reversedAt: 1 });
// The same payment can never settle the same invoice twice while active.
paymentAllocationSchema.index(
  { paymentId: 1, invoiceId: 1 },
  {
    unique: true,
    partialFilterExpression: { isReversed: false },
    name: "unique_active_payment_allocation",
  }
);

/**
 * Public, read-only invoice/receipt link. Only the SHA-256 hash of the token is
 * stored. Expiry, revocation and view counters are enforced on every request.
 */
const invoiceAccessTokenSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    tokenHash: { type: String, required: true, unique: true },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true, index: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice" },
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", required: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date },
    lastViewedAt: { type: Date },
    viewCount: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
invoiceAccessTokenSchema.index({ paymentId: 1, revokedAt: 1 });

export const CounterModel = models.ReceiptCounter || model("ReceiptCounter", counterSchema, "receiptcounters");
export const PaymentAllocationModel = models.PaymentAllocation || model("PaymentAllocation", paymentAllocationSchema);
export const InvoiceAccessTokenModel = models.InvoiceAccessToken || model("InvoiceAccessToken", invoiceAccessTokenSchema);

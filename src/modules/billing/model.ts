import { Schema, model, models } from "mongoose";

// A field literally named "type" inside an inline array schema is interpreted by
// Mongoose as a SchemaType declaration, so the item shape must be its own schema.
const lineItemSchema = new Schema(
  { name: String, amount: Number, type: String },
  { _id: false }
);

const invoiceSchema = new Schema(
  {
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", required: true, index: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: "Apartment", required: true, index: true },
    period: { type: String, required: true },
    lineItems: {
      type: [lineItemSchema],
      default: [],
    },
    subtotal: { type: Number, default: 0 },
    adjustments: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    balance: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"],
      default: "DRAFT",
      index: true,
    },
    issuedAt: { type: Date },
    dueDate: { type: Date, index: true },
    invoiceNo: { type: String, index: true },
  },
  { timestamps: true }
);
invoiceSchema.index({ tenancyId: 1, period: 1 }, { unique: true });

const paymentSchema = new Schema(
  {
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", index: true },
    tenancyId: { type: Schema.Types.ObjectId, ref: "Tenancy", required: true, index: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: "Apartment", index: true },
    amount: { type: Number, required: true },
    method: { type: String, enum: ["ONLINE", "CASH", "BANK", "MOBILE_WALLET"], default: "CASH" },
    reference: { type: String },
    status: {
      type: String,
      enum: ["PENDING_CONFIRMATION", "CONFIRMED", "REJECTED", "REVERSED"],
      default: "CONFIRMED",
      index: true,
    },
    gateway: { type: Schema.Types.Mixed },
    receiptNo: { type: String },
    creditAmount: { type: Number, default: 0 },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    paidAt: { type: Date, default: Date.now },
    proofUrl: { type: String },
    source: { type: String, enum: ["ADMIN", "TENANT_CLAIM", "GATEWAY"], default: "ADMIN" },
    note: { type: String },
  },
  { timestamps: true }
);
paymentSchema.index({ receiptNo: 1 }, { unique: true, partialFilterExpression: { receiptNo: { $exists: true, $ne: null } } });

export const InvoiceModel = models.Invoice || model("Invoice", invoiceSchema);
export const PaymentModel = models.Payment || model("Payment", paymentSchema);

import { Schema, model, models } from "mongoose";
import { DEFAULT_PAYMENT_SMS_TEMPLATE } from "@/modules/sms/template";

// A field literally named "type" inside an inline array schema is interpreted by
// Mongoose as a SchemaType declaration, so the item shape must be its own schema.
const utilityItemSchema = new Schema(
  { name: String, amount: Number, type: { type: String, enum: ["FIXED", "VARIABLE"], default: "FIXED" } },
  { _id: false }
);

// Configurable recurring charges. House Rent is required and cannot be disabled.
const chargeTypeSchema = new Schema(
  {
    key: { type: String, required: true },
    name: { type: String, required: true },
    nameBn: { type: String },
    kind: { type: String, enum: ["FIXED", "VARIABLE"], default: "FIXED" },
    enabled: { type: Boolean, default: true },
    required: { type: Boolean, default: false },
    defaultAmount: { type: Number, default: 0 }, // minor units
  },
  { _id: false }
);

export const HOUSE_RENT_KEY = "HOUSE_RENT";

export const DEFAULT_CHARGE_TYPES = [
  { key: HOUSE_RENT_KEY, name: "House Rent", kind: "FIXED", enabled: true, required: true, defaultAmount: 0 },
  { key: "GAS", name: "Gas Bill", kind: "FIXED", enabled: true, required: false, defaultAmount: 0 },
  { key: "WATER", name: "Water Bill", kind: "FIXED", enabled: true, required: false, defaultAmount: 0 },
  { key: "UTILITIES", name: "Utilities", kind: "VARIABLE", enabled: true, required: false, defaultAmount: 0 },
  { key: "SERVICE_CHARGE", name: "Service Charge", kind: "FIXED", enabled: true, required: false, defaultAmount: 0 },
] as const;

const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "singleton" },
    orgName: { type: String, default: "Home Rental" },
    currency: { type: String, default: "BDT" },
    timezone: { type: String, default: "Asia/Dhaka" },
    defaults: {
      billingDay: { type: Number, default: 1 },
      dueDay: { type: Number, default: 10 },
      lateFeePercent: { type: Number, default: 0 },
      graceDays: { type: Number, default: 0 },
    },
    utilityCatalog: {
      type: [utilityItemSchema],
      default: [
        { name: "Water", amount: 0, type: "FIXED" },
        { name: "Electricity", amount: 0, type: "VARIABLE" },
        { name: "Gas", amount: 0, type: "FIXED" },
        { name: "Internet", amount: 0, type: "FIXED" },
        { name: "Parking", amount: 0, type: "FIXED" },
      ],
    },
    chargeTypes: {
      type: [chargeTypeSchema],
      default: DEFAULT_CHARGE_TYPES.map((charge) => ({ ...charge })),
    },
    templates: {
      type: [
        { key: String, body: String },
      ],
      default: [
        { key: "RENT_REMINDER", body: "Hi {{tenantName}}, rent for {{month}} of {{amountDue}} is due on {{dueDate}}. Unit: {{unit}}." },
        { key: "PAYMENT_RECEIVED", body: "Hi {{tenantName}}, we received {{amountDue}} for {{month}}. Thank you." },
        { key: "OVERDUE", body: "Hi {{tenantName}}, {{month}} rent of {{amountDue}} is overdue. Please pay soon." },
      ],
    },
    sms: {
      enabled: { type: Boolean, default: true },
      template: { type: String, default: DEFAULT_PAYMENT_SMS_TEMPLATE },
      offlineWarningHours: { type: Number, default: 24 },
    },
  },
  { timestamps: true }
);

export const SettingsModel = models.Settings || model("Settings", settingsSchema);

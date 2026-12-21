import { Schema, model, models } from "mongoose";

const counterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export const CounterModel = models.ReceiptCounter || model("ReceiptCounter", counterSchema, "receiptcounters");

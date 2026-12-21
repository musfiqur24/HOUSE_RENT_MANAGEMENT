import { connectDB } from "@/lib/db";
import { PaymentModel } from "@/modules/billing/model";

export async function getPayment(id: string) {
  await connectDB();
  return PaymentModel.findById(id).lean();
}

export async function listPayments(filter: Record<string, any> = {}, limit = 200) {
  await connectDB();
  return PaymentModel.find(filter).sort({ paidAt: -1 }).limit(limit).lean();
}

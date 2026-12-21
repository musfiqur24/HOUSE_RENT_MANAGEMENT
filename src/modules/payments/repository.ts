import { connectDB } from "@/lib/db";
import { ownerFilter, type Viewer } from "@/lib/access";
import { PaymentModel } from "@/modules/billing/model";

export async function getPayment(id: string, viewer?: Viewer) {
  await connectDB();
  return PaymentModel.findOne({ _id: id, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
}

export async function listPayments(filter: Record<string, any> = {}, limit = 200, viewer?: Viewer) {
  await connectDB();
  return PaymentModel.find({ ...filter, ...(viewer ? ownerFilter(viewer) : {}) }).sort({ paidAt: -1 }).limit(limit).lean();
}

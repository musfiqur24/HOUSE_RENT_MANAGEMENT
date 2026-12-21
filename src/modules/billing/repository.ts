import { connectDB } from "@/lib/db";
import { ownerFilter, type Viewer } from "@/lib/access";

export async function listInvoices(filter: Record<string, any> = {}, viewer?: Viewer) {
  await connectDB();
  const { InvoiceModel } = await import("./model");
  return InvoiceModel.find({ ...filter, ...(viewer ? ownerFilter(viewer) : {}) }).sort({ createdAt: -1 }).lean();
}

export async function getInvoice(id: string, viewer?: Viewer) {
  await connectDB();
  const { InvoiceModel } = await import("./model");
  return InvoiceModel.findOne({ _id: id, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
}

import { connectDB } from "@/lib/db";
export async function listInvoices(filter: Record<string, any> = {}) {
  await connectDB();
  const { InvoiceModel } = await import("./model");
  return InvoiceModel.find(filter).sort({ createdAt: -1 }).lean();
}
export async function getInvoice(id: string) {
  await connectDB();
  const { InvoiceModel } = await import("./model");
  return InvoiceModel.findById(id).lean();
}

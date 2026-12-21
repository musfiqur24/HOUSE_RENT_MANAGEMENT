import { connectDB } from "@/lib/db";
import { TenancyModel } from "@/modules/tenancies/model";
import { generateInvoice } from "./service";

/**
 * Cron job: generates this month's draft invoice for every active tenancy.
 * Lives outside `actions.ts` on purpose: exports of a "use server" module are
 * publicly callable server actions.
 */
export async function generateMonthlyInvoices(): Promise<number> {
  await connectDB();
  const active = await TenancyModel.find({ status: "ACTIVE" }).lean();
  let count = 0;
  for (const tenancy of active) {
    try {
      const result = await generateInvoice({ tenancyId: String(tenancy._id) });
      if (result.created) count++;
    } catch (error) {
      console.error("[billing] invoice generation failed for tenancy", String(tenancy._id), error);
    }
  }
  return count;
}

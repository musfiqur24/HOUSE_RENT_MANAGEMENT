import { mobileRoute } from "@/modules/mobile/http";
import { tenantInvoicePdf } from "@/modules/mobile/tenant/documents";

export const dynamic = "force-dynamic";

/** Authenticated invoice PDF - tenant can only fetch their own tenancy's invoice. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return mobileRoute(request, async (viewer) => tenantInvoicePdf(viewer, id), { roles: ["TENANT"] });
}

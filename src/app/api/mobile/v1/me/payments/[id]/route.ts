import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { getMobilePayment } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return mobileRoute(request, async (viewer) => mobileOk(await getMobilePayment(viewer, id)), { roles: ["TENANT"] });
}

import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { getMobileMaintenanceRequest } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return mobileRoute(request, async (viewer) => mobileOk(await getMobileMaintenanceRequest(viewer, id)), { roles: ["TENANT"] });
}

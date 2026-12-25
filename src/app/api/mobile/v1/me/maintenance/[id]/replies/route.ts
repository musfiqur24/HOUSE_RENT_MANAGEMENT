import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { replyMobileMaintenanceRequest } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return mobileRoute(
    request,
    async (viewer) => {
      const body = await request.json().catch(() => null);
      return mobileOk(await replyMobileMaintenanceRequest(viewer, id, body), undefined, 201);
    },
    { roles: ["TENANT"] }
  );
}

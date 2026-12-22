import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { readMobileNotification } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return mobileRoute(request, async (viewer) => mobileOk(await readMobileNotification(viewer, id)));
}

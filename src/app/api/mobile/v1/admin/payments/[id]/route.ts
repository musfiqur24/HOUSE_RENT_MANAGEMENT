import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { getAdminMobilePayment } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return mobileRoute(request, async (viewer) => mobileOk(await getAdminMobilePayment(viewer, id)), { roles: ["ADMIN", "SUPER_ADMIN"] });
}

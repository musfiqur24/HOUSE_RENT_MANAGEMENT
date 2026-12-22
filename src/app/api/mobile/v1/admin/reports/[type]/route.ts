import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { runAdminMobileReport } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ type: string }> }) {
  const { type } = await ctx.params;
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(request, async (viewer) => mobileOk(await runAdminMobileReport(viewer, type, query)), { roles: ["ADMIN", "SUPER_ADMIN"] });
}

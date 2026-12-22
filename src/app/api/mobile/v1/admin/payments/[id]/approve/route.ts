import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { approveAdminMobilePayment } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return mobileRoute(
    request,
    async (viewer) => mobileOk(await approveAdminMobilePayment(viewer, id, await request.json().catch(() => ({})))),
    { roles: ["ADMIN", "SUPER_ADMIN"] }
  );
}

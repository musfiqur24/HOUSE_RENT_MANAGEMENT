import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { removeDevice } from "@/modules/mobile-auth/service";

export const dynamic = "force-dynamic";

/** DELETE /api/mobile/v1/devices/:id - remove a device (e.g. on logout). */
export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return mobileRoute(request, async (viewer) => {
    const { id } = await ctx.params;
    return mobileOk(await removeDevice(viewer.sub, id));
  });
}

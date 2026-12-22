import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { logoutMobile } from "@/modules/mobile-auth/service";

export const dynamic = "force-dynamic";

/** POST /api/mobile/v1/auth/logout - revoke this device's refresh family and clear its push token. */
export async function POST(request: Request) {
  return mobileRoute(request, async (viewer) => {
    const body = await request.json().catch(() => ({}));
    return mobileOk(await logoutMobile(viewer.sub, body));
  });
}

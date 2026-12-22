import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { logoutAllMobile } from "@/modules/mobile-auth/service";

export const dynamic = "force-dynamic";

/** POST /api/mobile/v1/auth/logout-all - revoke every mobile session of this user. */
export async function POST(request: Request) {
  return mobileRoute(request, async (viewer) => mobileOk(await logoutAllMobile(viewer.sub)));
}

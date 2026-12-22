import { mobileOk, mobilePublicRoute } from "@/modules/mobile/http";
import { refreshMobileSession } from "@/modules/mobile-auth/service";

export const dynamic = "force-dynamic";

/** POST /api/mobile/v1/auth/refresh - rotate the refresh token and issue a new access token. */
export async function POST(request: Request) {
  return mobilePublicRoute(request, async () => {
    const body = await request.json().catch(() => null);
    return mobileOk(await refreshMobileSession(body));
  });
}

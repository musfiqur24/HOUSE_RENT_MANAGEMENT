import { mobileOk, mobilePublicRoute, requestIp } from "@/modules/mobile/http";
import { loginMobile } from "@/modules/mobile-auth/service";

export const dynamic = "force-dynamic";

/** POST /api/mobile/v1/auth/login - phone/email + password -> access + rotating refresh token. */
export async function POST(request: Request) {
  return mobilePublicRoute(request, async () => {
    const body = await request.json().catch(() => null);
    return mobileOk(await loginMobile(body, { ip: requestIp(request) }));
  });
}

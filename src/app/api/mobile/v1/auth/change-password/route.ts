import { mobileOk, mobileRoute, requestIp } from "@/modules/mobile/http";
import { changeMobilePassword } from "@/modules/mobile-auth/service";

export const dynamic = "force-dynamic";

/** POST /api/mobile/v1/auth/change-password - forced on first login; revokes other sessions. */
export async function POST(request: Request) {
  return mobileRoute(
    request,
    async (viewer) => {
      const body = await request.json().catch(() => null);
      return mobileOk(await changeMobilePassword(viewer, body, { ip: requestIp(request) }));
    },
    { allowMustChangePassword: true }
  );
}

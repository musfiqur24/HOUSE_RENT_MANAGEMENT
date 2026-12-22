import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { registerDevice } from "@/modules/mobile-auth/service";

export const dynamic = "force-dynamic";

/** POST /api/mobile/v1/devices - register/update this device and its push token. */
export async function POST(request: Request) {
  return mobileRoute(request, async (viewer) => {
    const body = await request.json().catch(() => null);
    return mobileOk(await registerDevice(viewer.sub, body));
  });
}

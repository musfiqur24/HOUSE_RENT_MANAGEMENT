import { mobileOk, mobilePublicRoute } from "@/modules/mobile/http";
import { getAppConfig } from "@/modules/mobile/config";

export const dynamic = "force-dynamic";

/** GET /api/mobile/v1/app-config - public bootstrap config (versions, maintenance, currency). */
export async function GET(request: Request) {
  return mobilePublicRoute(request, async () => mobileOk(await getAppConfig()));
}

import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { getMobileTenancy } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return mobileRoute(request, async (viewer) => mobileOk(await getMobileTenancy(viewer)), { roles: ["TENANT"] });
}

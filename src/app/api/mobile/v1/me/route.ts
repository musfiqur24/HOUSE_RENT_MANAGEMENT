import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { getMobileMe, updateMobileMe } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return mobileRoute(request, async (viewer) => mobileOk(await getMobileMe(viewer)), { roles: ["TENANT"] });
}

export async function PATCH(request: Request) {
  return mobileRoute(
    request,
    async (viewer) => mobileOk(await updateMobileMe(viewer, await request.json().catch(() => null))),
    { roles: ["TENANT"] }
  );
}

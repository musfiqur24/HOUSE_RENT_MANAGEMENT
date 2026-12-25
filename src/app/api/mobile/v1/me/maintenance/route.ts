import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { listMobileMaintenanceRequests, createMobileMaintenanceRequest } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return mobileRoute(request, async (viewer) => mobileOk(await listMobileMaintenanceRequests(viewer)), { roles: ["TENANT"] });
}

export async function POST(request: Request) {
  return mobileRoute(
    request,
    async (viewer) => {
      const body = await request.json().catch(() => null);
      return mobileOk(await createMobileMaintenanceRequest(viewer, body), undefined, 201);
    },
    { roles: ["TENANT"] }
  );
}

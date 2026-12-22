import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { listAdminMobileBuildings } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return mobileRoute(request, async (viewer) => mobileOk(await listAdminMobileBuildings(viewer)), { roles: ["ADMIN", "SUPER_ADMIN"] });
}

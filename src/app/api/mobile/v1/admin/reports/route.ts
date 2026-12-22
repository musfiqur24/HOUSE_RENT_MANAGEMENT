import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { listAdminMobileReportDefinitions } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

/** Report registry (localized) so the app never hardcodes report names. */
export async function GET(request: Request) {
  return mobileRoute(request, async (viewer) => mobileOk(await listAdminMobileReportDefinitions(viewer)), { roles: ["ADMIN", "SUPER_ADMIN"] });
}

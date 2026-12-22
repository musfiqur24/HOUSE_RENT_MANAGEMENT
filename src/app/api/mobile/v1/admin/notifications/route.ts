import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { listAdminMobileNotifications } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(request, async (viewer) => mobileOk(await listAdminMobileNotifications(viewer, query)));
}

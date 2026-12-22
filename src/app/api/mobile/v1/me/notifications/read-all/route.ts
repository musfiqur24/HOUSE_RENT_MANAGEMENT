import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { readAllMobileNotifications } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return mobileRoute(request, async (viewer) => mobileOk(await readAllMobileNotifications(viewer)));
}

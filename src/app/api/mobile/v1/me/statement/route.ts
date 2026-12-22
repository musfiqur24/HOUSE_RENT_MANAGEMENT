import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { getMobileStatement } from "@/modules/mobile/tenant/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(request, async (viewer) => mobileOk(await getMobileStatement(viewer, query)), { roles: ["TENANT"] });
}

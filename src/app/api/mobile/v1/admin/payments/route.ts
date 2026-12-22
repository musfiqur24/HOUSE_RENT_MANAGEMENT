import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { listAdminMobilePayments, recordAdminMobilePayment } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(request, async (viewer) => mobileOk(await listAdminMobilePayments(viewer, query)), { roles: ["ADMIN", "SUPER_ADMIN"] });
}

export async function POST(request: Request) {
  return mobileRoute(
    request,
    async (viewer) => mobileOk(await recordAdminMobilePayment(viewer, await request.json().catch(() => null)), undefined, 201),
    { roles: ["ADMIN", "SUPER_ADMIN"] }
  );
}

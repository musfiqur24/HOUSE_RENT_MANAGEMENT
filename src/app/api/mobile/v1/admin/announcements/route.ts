import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { createAdminMobileAnnouncement, listAdminMobileAnnouncements } from "@/modules/mobile/admin/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(request, async (viewer) => mobileOk(await listAdminMobileAnnouncements(viewer, query)), { roles: ["ADMIN", "SUPER_ADMIN"] });
}

export async function POST(request: Request) {
  return mobileRoute(
    request,
    async (viewer) => mobileOk(await createAdminMobileAnnouncement(viewer, await request.json().catch(() => null)), undefined, 201),
    { roles: ["ADMIN", "SUPER_ADMIN"] }
  );
}

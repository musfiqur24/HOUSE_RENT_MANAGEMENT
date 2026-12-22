import { mobileRoute } from "@/modules/mobile/http";
import { tenantStatementPdf } from "@/modules/mobile/tenant/documents";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(request, async (viewer) => tenantStatementPdf(viewer, query as any), { roles: ["TENANT"] });
}

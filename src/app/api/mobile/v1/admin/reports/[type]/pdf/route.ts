import { mobileRoute } from "@/modules/mobile/http";
import { adminMobileReportPdf } from "@/modules/mobile/admin/service";
import { pdfResponse } from "@/modules/mobile/tenant/documents";

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ type: string }> }) {
  const { type } = await ctx.params;
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(
    request,
    async (viewer) => pdfResponse(await adminMobileReportPdf(viewer, type, query), `report-${type}.pdf`),
    { roles: ["ADMIN", "SUPER_ADMIN"] }
  );
}

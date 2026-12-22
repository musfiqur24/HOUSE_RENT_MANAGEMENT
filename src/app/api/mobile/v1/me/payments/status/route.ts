import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { getGatewayPaymentStatus } from "@/modules/mobile/tenant/service";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

/** Poll a gateway order; the server webhook is the only source of "confirmed". */
export async function GET(request: Request) {
  const orderId = new URL(request.url).searchParams.get("orderId") || "";
  return mobileRoute(
    request,
    async (viewer) => {
      if (!orderId) throw new AppError("orderId is required", 400, "VALIDATION");
      return mobileOk(await getGatewayPaymentStatus(viewer, orderId));
    },
    { roles: ["TENANT"] }
  );
}

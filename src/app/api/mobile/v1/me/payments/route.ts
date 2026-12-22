import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { createMobilePayment, listMobilePayments } from "@/modules/mobile/tenant/service";
import { AppError } from "@/lib/errors";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return mobileRoute(request, async (viewer) => mobileOk(await listMobilePayments(viewer, query)), { roles: ["TENANT"] });
}

/** Starts an online checkout or submits a manual claim. Requires an idempotency key. */
export async function POST(request: Request) {
  return mobileRoute(
    request,
    async (viewer) => {
      if (!rateLimit(clientKey(request, `mobile-pay:${viewer.sub}`), 10, 60_000).allowed) {
        throw new AppError("Too many payment attempts", 429, "RATE_LIMITED");
      }
      const body = await request.json().catch(() => null);
      return mobileOk(await createMobilePayment(viewer, body), undefined, 201);
    },
    { roles: ["TENANT"] }
  );
}

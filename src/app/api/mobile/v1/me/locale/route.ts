import { z } from "zod";
import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { UserModel } from "@/modules/auth/model";

export const dynamic = "force-dynamic";

/** POST /api/mobile/v1/me/locale - persist the app language on the user profile (any role). */
export async function POST(request: Request) {
  return mobileRoute(request, async (viewer) => {
    const { locale } = z.object({ locale: z.enum(["en", "bn"]) }).parse(await request.json().catch(() => null));
    await UserModel.updateOne({ _id: viewer.sub }, { $set: { locale } });
    return mobileOk({ locale });
  });
}

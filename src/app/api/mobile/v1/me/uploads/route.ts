import { mobileOk, mobileRoute } from "@/modules/mobile/http";
import { saveMobileUpload } from "@/modules/mobile/tenant/service";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

/** Multipart upload for payment proof (PNG/JPEG/WebP/PDF, max 5 MB). */
export async function POST(request: Request) {
  return mobileRoute(
    request,
    async () => {
      const form = await request.formData().catch(() => null);
      const file = form?.get("file");
      if (!(file instanceof File)) throw new AppError("file is required", 400, "VALIDATION");
      return mobileOk(await saveMobileUpload(file), undefined, 201);
    },
    { roles: ["TENANT", "ADMIN", "SUPER_ADMIN"] }
  );
}

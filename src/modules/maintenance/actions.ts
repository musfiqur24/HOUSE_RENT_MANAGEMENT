"use server";

import { revalidatePath } from "next/cache";
import { actionError, AppError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin, requireTenant } from "@/lib/rbac";
import { saveUpload } from "@/lib/uploads";
import { createMaintenanceRequest, addMaintenanceReply, updateMaintenanceStatus } from "./service";

const MAX_PHOTOS = 5;
const MAX_PHOTO_TOTAL_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

export async function createMaintenanceAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    if (!session) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    requireTenant(session);
    const files = formData.getAll("photos").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (files.length > MAX_PHOTOS) throw new AppError(`You can attach up to ${MAX_PHOTOS} photos.`, 400, "TOO_MANY_FILES");
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_PHOTO_TOTAL_BYTES) {
      throw new AppError("Total photo size must be 10 MB or less.", 400, "FILE_TOO_LARGE");
    }
    const photos = await Promise.all(
      files.map(async (file) => {
        const saved = await saveUpload(file, "maintenance", { allowed: PHOTO_TYPES, maxBytes: MAX_PHOTO_TOTAL_BYTES });
        return { url: saved.url, name: file.name || saved.name, type: saved.type, size: saved.size };
      })
    );
    const result = await createMaintenanceRequest(
      session.sub,
      session.tenancyId!,
      {
        title: formData.get("title"),
        description: formData.get("description"),
        photos,
      },
      session
    );
    revalidatePath("/portal/maintenance");
    return ok(result, "Maintenance request submitted.");
  } catch (err) {
    return actionError(err);
  }
}

export async function addMaintenanceReplyAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    if (!session) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    const requestId = String(formData.get("requestId") || "");
    const result = await addMaintenanceReply(session.sub, requestId, { body: formData.get("body") }, session);
    revalidatePath(`/portal/maintenance/${requestId}`);
    revalidatePath(`/admin/maintenance/${requestId}`);
    return ok(result, "Reply sent.");
  } catch (err) {
    return actionError(err);
  }
}

export async function updateMaintenanceStatusAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const requestId = String(formData.get("requestId") || "");
    const status = String(formData.get("status") || "");
    const result = await updateMaintenanceStatus(session.sub, requestId, status, session);
    revalidatePath(`/admin/maintenance/${requestId}`);
    revalidatePath("/admin/maintenance");
    revalidatePath(`/portal/maintenance/${requestId}`);
    return ok(result, "Status updated.");
  } catch (err) {
    return actionError(err);
  }
}

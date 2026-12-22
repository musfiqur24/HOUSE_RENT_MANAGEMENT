"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok, unauthorized } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { setSessionCookie } from "@/lib/session";
import { changePassword, updateProfile } from "@/modules/auth/service";

export async function updateProfileAction(_prev: unknown, formData: FormData) {
  try {
    const user = await getCurrentUser();
    if (!user) unauthorized();
    const result = await updateProfile(user.sub, {
      name: formData.get("name"),
      email: formData.get("email") || "",
      phone: formData.get("phone") || "",
    });
    revalidatePath("/admin", "layout");
    return ok(result, "Profile updated");
  } catch (err) {
    return actionError(err);
  }
}

/** Password change from the profile dialog: keeps the user signed in by rotating the cookie. */
export async function updatePasswordAction(_prev: unknown, formData: FormData) {
  try {
    const user = await getCurrentUser();
    if (!user) unauthorized();
    const { token } = await changePassword(user.sub, user.tokenVersion, {
      currentPassword: formData.get("currentPassword"),
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });
    await setSessionCookie(token);
    return ok(undefined, "Password updated");
  } catch (err) {
    return actionError(err);
  }
}

"use server";

import { redirect } from "next/navigation";
import { authenticate, changePassword } from "./service";
import { setSessionCookie, clearSessionCookie, getSession } from "@/lib/session";
import { actionError, ok } from "@/lib/errors";

export async function loginAction(_prev: unknown, formData: FormData) {
  try {
    const input = {
      phone: String(formData.get("phone") ?? ""),
      password: String(formData.get("password") ?? ""),
    };
    const { token, payload } = await authenticate(input);
    await setSessionCookie(token);
    if (payload.mustChangePassword) return redirect("/change-password");
    if (payload.role === "TENANT") return redirect("/portal/dashboard");
    return redirect("/admin/dashboard");
  } catch (err) {
    // redirect throws
    if (err && typeof err === "object" && "digest" in err) throw err;
    return actionError(err);
  }
}

export async function logoutAction() {
  await clearSessionCookie();
  redirect("/login");
}

export async function changePasswordAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getSession();
    if (!session) return redirect("/login");
    const input = {
      currentPassword: String(formData.get("currentPassword") ?? ""),
      newPassword: String(formData.get("newPassword") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    };
    const { token, payload } = await changePassword(session.sub, session.tokenVersion, input);
    await setSessionCookie(token);
    if (payload.role === "TENANT") return redirect("/portal/dashboard");
    return redirect("/admin/dashboard");
  } catch (err) {
    if (err && typeof err === "object" && "digest" in err) throw err;
    return actionError(err);
  }
}

export async function getCurrentSession() {
  return getSession();
}

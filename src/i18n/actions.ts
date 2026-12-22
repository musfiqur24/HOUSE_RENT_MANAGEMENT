"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/current-user";
import { connectDB } from "@/lib/db";
import { UserModel } from "@/modules/auth/model";
import { LOCALE_COOKIE, isLocale } from "./config";

/**
 * Persists the language in a cookie (applied on the next render) and, when
 * signed in, on the user's profile so a new device starts in their language.
 */
export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  const session = await getCurrentUser();
  if (session) {
    await connectDB();
    await UserModel.updateOne({ _id: session.sub }, { $set: { locale } });
  }
  revalidatePath("/", "layout");
}

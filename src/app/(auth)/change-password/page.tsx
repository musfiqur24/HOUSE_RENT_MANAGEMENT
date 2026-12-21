export const dynamic = "force-dynamic";
import { ChangePasswordForm } from "@/modules/auth/components/change-password-form";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";

export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <ChangePasswordForm />
    </main>
  );
}

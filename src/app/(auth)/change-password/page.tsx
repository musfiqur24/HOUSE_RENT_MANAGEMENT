export const dynamic = "force-dynamic";
import { ChangePasswordForm } from "@/modules/auth/components/change-password-form";
import { getCurrentUser } from "@/lib/current-user";
import { redirect } from "next/navigation";

export default async function ChangePasswordPage() {
  const session = await getCurrentUser();
  if (!session) redirect("/login");
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <ChangePasswordForm />
    </main>
  );
}

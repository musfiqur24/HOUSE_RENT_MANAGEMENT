export const dynamic = "force-dynamic";
import { LoginForm } from "@/modules/auth/components/login-form";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";

export default async function LoginPage() {
  const session = await getSession();
  if (session && !session.mustChangePassword) {
    redirect(session.role === "TENANT" ? "/portal/dashboard" : "/admin/dashboard");
  }
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <LoginForm />
    </main>
  );
}

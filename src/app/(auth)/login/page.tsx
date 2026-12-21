export const dynamic = "force-dynamic";
import { LoginForm } from "@/modules/auth/components/login-form";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await getSession();
  if (session && !session.mustChangePassword) {
    redirect(session.role === "TENANT" ? "/portal/dashboard" : "/admin/dashboard");
  }
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#eef8f2_0%,#d3ecdf_26%,#f5f9f6_50%,#bfe0d1_76%,#e8f6ee_100%)] px-4 py-8 sm:py-12">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-300/50 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-brand-400/30 blur-3xl" />
      <div className="pointer-events-none absolute left-1/3 top-1/2 h-64 w-64 rounded-full bg-emerald-200/50 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 top-0 h-64 w-64 rounded-full bg-amber-100/50 blur-3xl" />
      <LoginForm />
    </main>
  );
}

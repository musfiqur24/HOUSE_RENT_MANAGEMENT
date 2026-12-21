import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { AdminShell } from "@/components/layout/admin-shell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  requireAdmin(user);
  return <AdminShell userName={user.name} role={user.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN"}>{children}</AdminShell>;
}

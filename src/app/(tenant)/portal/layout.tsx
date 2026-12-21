import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { requireTenant } from "@/lib/rbac";
import { TenantShell } from "@/components/layout/tenant-shell";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  requireTenant(user);
  return <TenantShell userName={user.name}>{children}</TenantShell>;
}

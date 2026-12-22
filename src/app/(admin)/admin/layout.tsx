import { Suspense, ViewTransition } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { AdminShell } from "@/components/layout/admin-shell";
import { MinimumDelay } from "@/components/loading/minimum-delay";
import { AdminPageSkeleton } from "@/components/ui/skeleton";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  requireAdmin(user);
  return (
    <AdminShell userName={user.name} role={user.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN"}>
      <Suspense
        fallback={
          <ViewTransition exit="slide-down" default="none">
            <AdminPageSkeleton />
          </ViewTransition>
        }
      >
        <ViewTransition enter="slide-up" default="none">
          <MinimumDelay ms={200}>{children}</MinimumDelay>
        </ViewTransition>
      </Suspense>
    </AdminShell>
  );
}

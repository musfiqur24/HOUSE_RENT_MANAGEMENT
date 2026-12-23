import { Suspense, ViewTransition } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { AdminShell } from "@/components/layout/admin-shell";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { MinimumDelay } from "@/components/loading/minimum-delay";
import { AdminPageSkeleton } from "@/components/ui/skeleton";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  requireAdmin(user);
  return (
    <AdminShell
      user={{
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN",
      }}
    >
      <Breadcrumbs />
      <div className="mt-4">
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
      </div>
    </AdminShell>
  );
}

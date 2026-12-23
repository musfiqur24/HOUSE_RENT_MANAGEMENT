import { Suspense, ViewTransition } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { requireTenant } from "@/lib/rbac";
import { TenantShell } from "@/components/layout/tenant-shell";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { MinimumDelay } from "@/components/loading/minimum-delay";
import { PortalPageSkeleton } from "@/components/ui/skeleton";

export default async function TenantPortalLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  requireTenant(user);
  return (
    <TenantShell userName={user.name}>
      <Breadcrumbs />
      <div className="mt-4">
        <Suspense
          fallback={
            <ViewTransition exit="slide-down" default="none">
              <PortalPageSkeleton />
            </ViewTransition>
          }
        >
          <ViewTransition enter="slide-up" default="none">
            <MinimumDelay ms={200}>{children}</MinimumDelay>
          </ViewTransition>
        </Suspense>
      </div>
    </TenantShell>
  );
}

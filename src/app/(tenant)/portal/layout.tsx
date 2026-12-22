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
      <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_18px_44px_-28px_rgba(16,24,40,0.35)] backdrop-blur-sm sm:p-6">
        <Breadcrumbs />
        <div className="mt-5">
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
      </div>
    </TenantShell>
  );
}

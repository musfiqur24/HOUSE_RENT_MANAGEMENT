export const dynamic = "force-dynamic";
import { PageTitle, Badge, EmptyState } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
import { Modal } from "@/components/ui/modal";
import { listAdmins } from "@/modules/admins/service";
import { CreateAdminForm } from "@/modules/admins/components/create-admin-form";
import { AdminRowActions } from "@/modules/admins/components/admin-row-actions";
import { getCurrentUser } from "@/lib/current-user";
import { formatDateLocalized } from "@/lib/format";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { ShieldCheck, UserPlus } from "lucide-react";

export default async function AdminsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN") redirect("/admin/dashboard");
  const [admins, locale] = await Promise.all([listAdmins(), getLocale()]);

  return (
    <>
      <PageTitle
        title="Admins"
        subtitle="Create admin workspaces and control access to their buildings and tenants"
        action={
          <Modal
            title="Create admin"
            description="The admin gets their own workspace and signs in with phone."
            trigger={<><UserPlus className="mr-2 h-4 w-4" /> Create admin</>}
          >
            <CreateAdminForm />
          </Modal>
        }
      />
      {admins.length === 0 ? (
        <EmptyState title="No admins yet" description="Create the first admin workspace to get started." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {admins.map((admin) => (
            <AppCard
              key={String(admin._id)}
              icon={ShieldCheck}
              title={admin.name}
              action={<Badge tone={admin.isActive ? "green" : "slate"}>{admin.isActive ? "Active" : "Disabled"}</Badge>}
              footer={<AdminRowActions adminId={String(admin._id)} isActive={!!admin.isActive} />}
            >
              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-muted">Phone</dt>
                  <dd className="truncate font-medium">{admin.phone}</dd>
                </div>
                {admin.email && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-muted">Email</dt>
                    <dd className="truncate">{admin.email}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-muted">Created</dt>
                  <dd>{formatDateLocalized(admin.createdAt, locale)}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-muted">Last login</dt>
                  <dd>{admin.lastLoginAt ? formatDateLocalized(admin.lastLoginAt, locale) : "Never"}</dd>
                </div>
              </dl>
            </AppCard>
          ))}
        </div>
      )}
    </>
  );
}

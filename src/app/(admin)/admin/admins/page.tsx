export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, Badge, EmptyState } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { listAdmins } from "@/modules/admins/service";
import { CreateAdminForm } from "@/modules/admins/components/create-admin-form";
import { AdminRowActions } from "@/modules/admins/components/admin-row-actions";
import { getCurrentUser } from "@/lib/current-user";
import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";

export default async function AdminsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN") redirect("/admin/dashboard");
  const admins = await listAdmins();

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
      <div className="space-y-3">
        {admins.length === 0 ? (
          <EmptyState title="No admins yet" description="Create the first admin workspace to get started." />
        ) : (
          admins.map((admin) => (
            <Card key={String(admin._id)}>
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{admin.name}</span>
                    <Badge tone={admin.isActive ? "green" : "slate"}>{admin.isActive ? "active" : "disabled"}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{admin.phone}{admin.email ? ` · ${admin.email}` : ""}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Created {new Date(admin.createdAt).toLocaleDateString()}
                    {admin.lastLoginAt ? ` · Last login ${new Date(admin.lastLoginAt).toLocaleDateString()}` : " · Never signed in"}
                  </p>
                </div>
                <AdminRowActions adminId={String(admin._id)} isActive={!!admin.isActive} />
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </>
  );
}

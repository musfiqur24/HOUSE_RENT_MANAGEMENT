export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { listMaintenanceRequests } from "@/modules/maintenance/service";
import { NewMaintenanceRequest } from "@/modules/maintenance/components/maintenance-forms";
import { PageTitle, Card, CardContent, Badge, EmptyState } from "@/components/ui/primitives";
import { getTranslations, getLocale } from "next-intl/server";
import { formatDateTimeDhaka } from "@/lib/format";
import Link from "next/link";

const STATUS_TONE: Record<string, "green" | "amber" | "blue" | "slate"> = {
  PENDING: "amber",
  APPROVED: "blue",
  ONGOING: "amber",
  COMPLETED: "green",
};

export default async function TenantMaintenancePage() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const [requests, t, statusT, locale] = await Promise.all([
    listMaintenanceRequests(user),
    getTranslations("maintenance"),
    getTranslations("status"),
    getLocale(),
  ]);

  return (
    <>
      <PageTitle title={t("title")} subtitle={t("subtitle")} action={<NewMaintenanceRequest />} />
      {requests.length === 0 ? (
        <EmptyState title={t("empty")} description={t("emptyHint")} />
      ) : (
        <div className="space-y-3">
          {requests.map((request) => (
            <Link key={String(request._id)} href={`/portal/maintenance/${String(request._id)}`} className="block">
              <Card>
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{request.title}</p>
                    <Badge tone={STATUS_TONE[request.status] || "slate"}>{statusT(request.status as never)}</Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{request.description}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {formatDateTimeDhaka(request.createdAt, locale)}
                    {request.photos?.length > 0 ? ` · ${t("photosCount", { count: request.photos.length })}` : ""}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

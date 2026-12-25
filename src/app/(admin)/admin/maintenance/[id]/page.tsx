export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/current-user";
import { getMaintenanceRequest } from "@/modules/maintenance/service";
import { MaintenanceReplyForm, MaintenanceStatusForm } from "@/modules/maintenance/components/maintenance-forms";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { FileText, Wrench } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { formatDateTimeDhaka } from "@/lib/format";
import { AppError } from "@/lib/errors";

const STATUS_TONE: Record<string, "green" | "amber" | "blue" | "slate"> = {
  PENDING: "amber",
  APPROVED: "blue",
  ONGOING: "amber",
  COMPLETED: "green",
};

export default async function AdminMaintenanceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const [t, statusT, locale] = await Promise.all([getTranslations("maintenance"), getTranslations("status"), getLocale()]);
  let request: Awaited<ReturnType<typeof getMaintenanceRequest>>;
  try {
    request = await getMaintenanceRequest(id, user);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
    throw err;
  }

  await connectDB();
  const tenancy = await TenancyModel.findById(request.tenancyId).select("tenantProfileId apartmentId").lean();
  const profile = tenancy ? await TenantProfileModel.findById(tenancy.tenantProfileId).select("fullName").lean() : null;
  const apartment = tenancy ? await ApartmentModel.findById(tenancy.apartmentId).select("unitCode").lean() : null;
  const tenantLabel = `${profile?.fullName || "Tenant"}${apartment?.unitCode ? ` · ${apartment.unitCode}` : ""}`;

  return (
    <>
      <PageTitle
        title={request.title}
        subtitle={`${tenantLabel} · ${t("createdAt")}: ${formatDateTimeDhaka(request.createdAt, locale)}`}
        action={<Badge tone={STATUS_TONE[request.status] || "slate"}>{statusT(request.status as never)}</Badge>}
      />
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <Wrench className="h-4 w-4 text-brand-700" aria-hidden />
                {t("title")}
              </h2>
              <MaintenanceStatusForm requestId={String(request._id)} status={request.status} />
            </div>
            <p className="whitespace-pre-wrap text-sm text-slate-700">{request.description}</p>
            {(request.acknowledgedAt || request.completedAt) && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
                {request.acknowledgedAt && <span>{t("acknowledgedAt")}: {formatDateTimeDhaka(request.acknowledgedAt, locale)}</span>}
                {request.completedAt && <span>{t("completedAt")}: {formatDateTimeDhaka(request.completedAt, locale)}</span>}
              </div>
            )}
            {request.photos?.length > 0 && (
              <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3">
                {request.photos.map((photo: { url: string; name?: string; type?: string }, index: number) => {
                  const isImage = (typeof photo.type === "string" && photo.type.startsWith("image/")) || /\.(png|jpe?g|webp|gif)$/i.test(photo.url || "");
                  return (
                    <a key={`${photo.url}-${index}`} href={photo.url} target="_blank" rel="noreferrer" className="group block">
                      {isImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo.url} alt={photo.name || ""} className="h-28 w-28 rounded-xl border border-slate-200 object-cover group-hover:opacity-90" />
                      ) : (
                        <span className="flex h-28 w-28 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 text-center text-xs text-slate-600 group-hover:bg-slate-100">
                          <FileText className="h-6 w-6 text-red-500" aria-hidden />
                          <span className="line-clamp-2 break-all">{photo.name || "PDF"}</span>
                        </span>
                      )}
                    </a>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">{t("replies")}</h2>
            {request.replies?.length === 0 ? (
              <p className="text-sm text-slate-500">—</p>
            ) : (
              request.replies.map((reply: { _id?: unknown; authorRole: string; body: string; at: Date }, index: number) => (
                <div key={String(reply._id || index)} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                  <p className="text-xs font-medium text-slate-500">
                    {reply.authorRole === "TENANT" ? t("replyTenant") : t("replyAdmin")} · {formatDateTimeDhaka(reply.at, locale)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{reply.body}</p>
                </div>
              ))
            )}
            <div className="border-t border-slate-100 pt-3">
              <MaintenanceReplyForm requestId={String(request._id)} />
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

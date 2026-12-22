export const dynamic = "force-dynamic";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser } from "@/modules/tenancies/repository";
import { listAnnouncementsForTenant, localizedAnnouncement } from "@/modules/notifications/service";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDateTimeDhaka } from "@/lib/format";

export default async function TenantAnnouncementDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user?.tenancyId) notFound();
  const tenancy = await getActiveTenancyForUser(user.sub);
  if (!tenancy) notFound();
  const list = await listAnnouncementsForTenant({
    apartmentId: String((tenancy as any).apartmentId),
    startDate: new Date((tenancy as any).startDate),
    ownerId: (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined,
  });
  const announcement: any = list.find((item: any) => String(item._id) === id);
  if (!announcement) notFound();
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  const content = localizedAnnouncement(announcement, locale);

  return (
    <>
      <PageTitle title={content.title || t("announcements.detailTitle")} subtitle={formatDateTimeDhaka(announcement.publishAt, locale)} />
      <Card>
        <CardContent className="space-y-3 p-5">
          {content.fallback && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t("announcements.fallbackNotice")}</p>}
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{content.body}</div>
        </CardContent>
      </Card>
    </>
  );
}

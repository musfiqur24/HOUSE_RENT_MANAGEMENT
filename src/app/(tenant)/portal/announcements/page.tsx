export const dynamic = "force-dynamic";
import Link from "next/link";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser } from "@/modules/tenancies/repository";
import { listAnnouncementsForTenant, localizedAnnouncement } from "@/modules/notifications/service";
import { PageTitle, Card, CardContent, EmptyState } from "@/components/ui/primitives";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDateTimeDhaka } from "@/lib/format";

export default async function TenantAnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const tenancy = await getActiveTenancyForUser(user.sub);
  if (!tenancy) return null;
  const [list, locale, t] = await Promise.all([
    listAnnouncementsForTenant({
      apartmentId: String((tenancy as any).apartmentId),
      startDate: new Date((tenancy as any).startDate),
      ownerId: (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined,
    }),
    getLocale(),
    getTranslations(),
  ]);
  return (
    <>
      <PageTitle title={t("announcements.title")} subtitle={t("announcements.subtitle")} />
      {list.length === 0 ? <EmptyState title={t("announcements.empty")} /> : (
        <div className="space-y-4">
          {list.map((announcement: any) => {
            const content = localizedAnnouncement(announcement, locale);
            return (
              <Card key={String(announcement._id)}>
                <CardContent className="p-5">
                  <Link href={`/portal/announcements/${String(announcement._id)}`} className="font-semibold hover:text-brand-700">{content.title}</Link>
                  <p className="mt-1 text-xs text-slate-500">{formatDateTimeDhaka(announcement.publishAt, locale)}</p>
                  <div className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm text-slate-700">{content.body}</div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

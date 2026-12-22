export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, EmptyState, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { connectDB } from "@/lib/db";
import { AnnouncementModel } from "@/modules/notifications/model";
import { CreateAnnouncementForm } from "@/modules/notifications/components/create-announcement-form";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDateTimeDhaka } from "@/lib/format";
import { redirect } from "next/navigation";
import { Megaphone } from "lucide-react";

export default async function AdminAnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const [list, t, locale] = await Promise.all([
    AnnouncementModel.find(ownerFilter(user)).sort({ createdAt: -1 }).lean(),
    getTranslations(),
    getLocale(),
  ]);
  return (
    <>
      <PageTitle
        title={t("announcements.title")}
        subtitle={t("announcements.subtitle")}
        action={
          <Modal title={t("announcements.create")} description={t("announcements.subtitle")} size="lg" trigger={<><Megaphone className="mr-2 h-4 w-4" /> {t("announcements.create")}</>}>
            <CreateAnnouncementForm />
          </Modal>
        }
      />
      {list.length === 0 ? <EmptyState title={t("announcements.empty")} /> : (
        <div className="grid gap-3 xl:grid-cols-2">
          {list.map((announcement: any) => {
            const preferred = locale === "bn" ? announcement.bodyBn || announcement.body : announcement.bodyEn || announcement.body;
            return (
              <Card key={String(announcement._id)}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-semibold">{locale === "bn" ? announcement.titleBn || announcement.title : announcement.titleEn || announcement.title}</h2>
                    <span className="shrink-0 text-xs text-slate-500">{formatDateTimeDhaka(announcement.publishAt, locale)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{preferred}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                    <Badge tone="blue">{announcement.target.type}{announcement.target.ids?.length ? ` · ${announcement.target.ids.length}` : ""}</Badge>
                    {announcement.sendSms && <Badge tone="amber">{t("status.SMS")}</Badge>}
                    {announcement.expiresAt && <Badge tone="slate">{t("announcements.expiresAt")}: {formatDateTimeDhaka(announcement.expiresAt, locale)}</Badge>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

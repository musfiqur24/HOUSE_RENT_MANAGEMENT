import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/current-user";
import { Card, CardContent, PageTitle } from "@/components/ui/primitives";
import { listNotificationsForUser, safeNotificationLink } from "@/modules/notifications/service";
import { markAllReadAction } from "@/modules/notifications/actions";
import { MarkReadButton, NotificationOpenButton } from "./notification-actions";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

/** Shared full-page notification list for admin and tenant shells. */
export async function NotificationListPage({ page = 1 }: { page?: number }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const t = await getTranslations();
  const currentPage = Math.max(1, Math.floor(page));
  const { items, unread } = await listNotificationsForUser(user, {
    limit: PAGE_SIZE,
    skip: (currentPage - 1) * PAGE_SIZE,
  });

  const message = (item: any, kind: "title" | "body") => {
    const key = kind === "title" ? item.titleKey : item.bodyKey;
    if (key && t.has(key as never)) return t(key as never, item.params as never);
    return (kind === "title" ? item.title : item.body) || "";
  };

  return (
    <>
      <PageTitle
        title={t("notifications.title")}
        subtitle={unread > 0 ? t("notifications.unread", { count: unread }) : t("notifications.subtitle")}
        action={
          unread > 0 ? (
            <form action={markAllReadAction}>
              <button type="submit" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700">
                {t("notifications.markAll")}
              </button>
            </form>
          ) : undefined
        }
      />

      <div className="space-y-3">
        {items.length === 0 && (
          <Card>
            <CardContent className="p-6 text-sm text-slate-600">{t("notifications.empty")}</CardContent>
          </Card>
        )}
        {items.map((item: any) => {
          const link = safeNotificationLink(item.link, user.role);
          return (
            <Card key={String(item._id)} className={cn(!item.isRead && "border-brand-200 bg-brand-50/40")}>
              <CardContent className="flex items-start gap-3 p-4">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", item.isRead ? "bg-slate-200" : "bg-brand-600")} />
                <NotificationOpenButton id={String(item._id)} link={link} unread={!item.isRead}>
                  <span className="block">
                    <span className="block text-sm font-medium text-slate-900">{message(item, "title")}</span>
                    {message(item, "body") && <span className="mt-0.5 block text-sm text-slate-600">{message(item, "body")}</span>}
                    <span className="mt-1 block text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</span>
                  </span>
                </NotificationOpenButton>
                {!item.isRead && <MarkReadButton id={String(item._id)} />}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <nav className="mt-5 flex items-center justify-between text-sm">
        {currentPage > 1 ? (
          <Link href={`?page=${currentPage - 1}`} className="font-medium text-brand-700">
            ← {t("common.back")}
          </Link>
        ) : <span />}
        {items.length === PAGE_SIZE ? (
          <Link href={`?page=${currentPage + 1}`} className="font-medium text-brand-700">
            {t("notifications.loadMore")} →
          </Link>
        ) : <span />}
      </nav>
    </>
  );
}

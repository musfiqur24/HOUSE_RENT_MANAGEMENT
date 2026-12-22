export const dynamic = "force-dynamic";
import { NotificationListPage } from "@/modules/notifications/components/notification-list-page";

export default async function PortalNotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  return <NotificationListPage page={Number(page) || 1} />;
}

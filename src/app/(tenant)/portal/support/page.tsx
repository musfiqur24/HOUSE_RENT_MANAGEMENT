export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, EmptyState } from "@/components/ui/primitives";
export default function SupportPage() {
  return (
    <>
      <PageTitle title="Support & maintenance" subtitle="Maintenance requests (coming soon)" />
      <EmptyState title="No requests yet" description="Request submission will be enabled in a later phase." />
    </>
  );
}

export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader } from "@/components/ui/primitives";
import { SendSmsForm } from "@/modules/notifications/components/send-sms-form";

export default function MessagesPage() {
  return (
    <>
      <PageTitle title="Messages (SMS)" subtitle="Send SMS to tenants via pluggable provider" />
      <Card className="max-w-2xl"><CardHeader><h2 className="font-semibold">Compose message</h2></CardHeader><CardContent><SendSmsForm /></CardContent></Card>
    </>
  );
}

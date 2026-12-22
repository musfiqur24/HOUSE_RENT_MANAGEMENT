export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { SendSmsForm } from "@/modules/notifications/components/send-sms-form";
import { MessageSquare } from "lucide-react";

export default function MessagesPage() {
  return (
    <>
      <PageTitle
        title="Messages (SMS)"
        subtitle="Send SMS to tenants via pluggable provider"
        action={
          <Modal title="Compose message" description="Choose an audience and write the message." size="lg" trigger={<><MessageSquare className="mr-2 h-4 w-4" /> Compose message</>}>
            <SendSmsForm />
          </Modal>
        }
      />
      <Card>
        <CardContent className="p-5 text-sm text-slate-600">
          Messages are queued per recipient and delivered through the configured SMS provider. Delivery logs, retries and gateway
          status are available on the SMS page.
        </CardContent>
      </Card>
    </>
  );
}

export const dynamic = "force-dynamic";
import { PayNowForm } from "@/modules/payments/components/pay-now-form";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";

export default function PayPage() {
  return (
    <>
      <PageTitle title="Pay now" subtitle="Online payment (mock gateway in development)" />
      <Card className="max-w-xl"><CardContent className="p-5"><PayNowForm /></CardContent></Card>
    </>
  );
}

export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
export default function ReportsPage() {
  return (
    <>
      <PageTitle title="Reports" subtitle="Collection, dues and ledger reports" />
      <Card><CardContent className="p-5 text-sm text-slate-600">Report building and CSV/PDF export will be completed in a later phase.</CardContent></Card>
    </>
  );
}

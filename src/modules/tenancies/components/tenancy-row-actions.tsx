"use client";

import { EndTenancyDialog } from "@/modules/tenancies/components/tenancy-dialogs";
import { Trash2 } from "lucide-react";

/** End tenancy for one tenancy row. Rent is not updated from tenant pages. */
export function TenancyRowActions({ tenancyId, active }: { tenancyId: string; active: boolean }) {
  return (
    <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
      {active && (
        <EndTenancyDialog tenancyId={tenancyId} trigger={<Trash2 className="h-3.5 w-3.5" />} triggerLabel="End tenancy" triggerClassName="h-8 min-h-8 w-8 px-0 py-0" />
      )}
    </div>
  );
}

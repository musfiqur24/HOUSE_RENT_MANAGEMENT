"use client";

import { EndTenancyDialog, UpdateRentDialog } from "@/modules/tenancies/components/tenancy-dialogs";
import { Pencil, Trash2 } from "lucide-react";

/** Edit (rent) / delete (end tenancy) for one tenancy row. */
export function TenancyRowActions({ tenancyId, rentMinor, active }: { tenancyId: string; rentMinor: number; active: boolean }) {
  return (
    <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
      <UpdateRentDialog tenancyId={tenancyId} currentRentMinor={rentMinor} trigger={<Pencil className="h-3.5 w-3.5" />} triggerLabel="Update rent" triggerClassName="h-8 min-h-8 w-8 px-0 py-0" />
      {active && (
        <EndTenancyDialog tenancyId={tenancyId} trigger={<Trash2 className="h-3.5 w-3.5" />} triggerLabel="End tenancy" triggerClassName="h-8 min-h-8 w-8 px-0 py-0" />
      )}
    </div>
  );
}

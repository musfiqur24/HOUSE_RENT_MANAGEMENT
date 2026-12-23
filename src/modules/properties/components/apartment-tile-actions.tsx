"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Power, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { setApartmentActiveAction } from "@/modules/properties/actions";
import { ApartmentDeleteDialog } from "@/modules/properties/components/apartment-delete-dialog";

/** Active/inactive toggle and delete for one apartment tile on the floor card. */
export function ApartmentTileActions({
  apartmentId,
  unitCode,
  status,
}: {
  apartmentId: string;
  unitCode: string;
  status: string;
}) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const inactive = status === "MAINTENANCE";
  const occupied = status === "OCCUPIED";

  const toggleActive = () => {
    const formData = new FormData();
    formData.set("apartmentId", apartmentId);
    formData.set("active", String(inactive));
    startTransition(async () => {
      const result: any = await setApartmentActiveAction(null, formData);
      if (result?.ok) {
        toast.success(result.message || "Updated");
        router.refresh();
      } else {
        toast.error(result?.error || "Could not update the apartment");
      }
    });
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggleActive}
        disabled={pending || occupied}
        title={occupied ? "Occupied" : inactive ? "Inactive - click to activate" : "Active - click to deactivate"}
        aria-label={occupied ? "Apartment occupied" : inactive ? "Mark apartment active" : "Mark apartment inactive"}
        className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {inactive ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
      </button>
      <ApartmentDeleteDialog
        apartmentId={apartmentId}
        unitCode={unitCode}
        triggerClassName="h-7 min-h-7 w-7 px-0 py-0"
        trigger={<Trash2 className="h-3.5 w-3.5" />}
      />
    </div>
  );
}

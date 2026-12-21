"use client";

import { useActionState } from "react";
import { resetAdminPasswordAction, setAdminActiveAction } from "@/modules/admins/actions";
import { Button, Input } from "@/components/ui/primitives";

export function AdminRowActions({ adminId, isActive }: { adminId: string; isActive: boolean }) {
  const [toggleState, toggleAction, togglePending] = useActionState(setAdminActiveAction, null);
  const [resetState, resetAction, resetPending] = useActionState(resetAdminPasswordAction, null);

  return (
    <div className="space-y-2">
      <form action={toggleAction}>
        <input type="hidden" name="adminId" value={adminId} />
        <input type="hidden" name="isActive" value={isActive ? "false" : "true"} />
        <Button type="submit" variant={isActive ? "secondary" : "primary"} className="min-h-9 px-3 py-1.5 text-xs" disabled={togglePending}>
          {togglePending ? "Saving..." : isActive ? "Disable" : "Enable"}
        </Button>
      </form>

      <details className="rounded-lg border border-slate-200 p-2">
        <summary className="cursor-pointer text-xs font-medium text-slate-600">Reset password</summary>
        <form action={resetAction} className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input type="hidden" name="adminId" value={adminId} />
          <Input name="password" type="password" minLength={8} required placeholder="New temporary password" className="min-h-9 py-1.5 text-xs" />
          <Button type="submit" variant="secondary" className="min-h-9 px-3 py-1.5 text-xs" disabled={resetPending}>
            {resetPending ? "..." : "Reset"}
          </Button>
        </form>
        {resetState && !resetState.ok && <p className="mt-1 text-xs text-red-600">{resetState.error}</p>}
        {resetState?.ok && <p className="mt-1 text-xs text-green-700">{resetState.message}</p>}
      </details>

      {toggleState && !toggleState.ok && <p className="text-xs text-red-600">{toggleState.error}</p>}
    </div>
  );
}

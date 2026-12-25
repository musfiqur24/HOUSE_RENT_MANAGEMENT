"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { resetTenantPasswordAction } from "@/modules/tenancies/actions";

function ResetTenantPasswordForm({ tenancyId, onSuccess }: { tenancyId: string; onSuccess: () => void }) {
  const [state, action, pending] = useActionState(resetTenantPasswordAction, null);
  const toast = useToast();
  const router = useRouter();
  const handledState = useRef<unknown>(null);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || "Temporary password set");
      onSuccess();
      router.refresh();
    } else {
      toast.error(state.error || "Could not reset the password");
    }
  }, [state, toast, onSuccess, router]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <p className="text-sm text-slate-600">
        This sets a new temporary password, signs the tenant out everywhere, and forces a password change on next
        login. Use Show/Copy afterwards to share it with the tenant.
      </p>
      
      <FormActions>
        <Button type="submit" variant="danger" loading={pending}>
          Reset password
        </Button>
      </FormActions>
    </form>
  );
}

/**
 * Admin-visible tenant password: masked until Show/Copy fetches it from the
 * audited reveal endpoint. The plaintext is never part of page props.
 */
export function TenantPasswordField({ tenancyId, hasPassword }: { tenancyId: string; hasPassword: boolean }) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState<"view" | "copy" | null>(null);
  const [error, setError] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const toast = useToast();

  const fetchPassword = async (intent: "view" | "copy") => {
    setBusy(intent);
    setError("");
    try {
      const response = await fetch(`/api/admin/tenants/${tenancyId}/password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { available?: boolean; password?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not fetch the password");
      if (!data.available || !data.password) {
        setError("Not available — reset to set a new one");
        return;
      }
      setRevealed(data.password);
      if (intent === "copy") {
        try {
          await navigator.clipboard.writeText(data.password);
          toast.success("Password copied");
        } catch {
          toast.error("Could not copy automatically — password is shown above");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not fetch the password");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">Password</p>
      <div className="mt-0.5 break-words font-mono text-sm font-medium text-slate-900">
        {revealed ?? (hasPassword ? "••••••••••" : "Not available — reset to set a new one")}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {hasPassword &&
          (revealed ? (
            <Button type="button" variant="secondary" className="min-h-9 px-3 py-1.5 text-xs" onClick={() => setRevealed(null)}>
              Hide
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 py-1.5 text-xs"
              loading={busy === "view"}
              disabled={busy !== null}
              onClick={() => void fetchPassword("view")}
            >
              Show
            </Button>
          ))}
        {hasPassword && (
          <Button
            type="button"
            variant="secondary"
            className="min-h-9 px-3 py-1.5 text-xs"
            loading={busy === "copy"}
            disabled={busy !== null}
            onClick={() => void fetchPassword("copy")}
          >
            Copy
          </Button>
        )}
        <Button type="button" variant="secondary" className="min-h-9 px-3 py-1.5 text-xs" onClick={() => setResetOpen(true)}>
          Reset
        </Button>
      </div>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      <Modal
        title="Reset tenant password"
        description="The tenant will be signed out everywhere and must change the password on next login."
        open={resetOpen}
        onOpenChange={setResetOpen}
        size="form"
        sheetOnMobile
      >
        <ResetTenantPasswordForm
          tenancyId={tenancyId}
          onSuccess={() => {
            setResetOpen(false);
            setRevealed(null);
          }}
        />
      </Modal>
    </div>
  );
}

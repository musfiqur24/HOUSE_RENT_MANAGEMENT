"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useModalClose } from "@/components/ui/modal";

type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; kind: ToastKind; message: string };
type ToastApi = {
  show: (kind: ToastKind, message: string, durationMs?: number) => void;
  success: (message: string, durationMs?: number) => void;
  error: (message: string, durationMs?: number) => void;
  info: (message: string, durationMs?: number) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const STYLES: Record<ToastKind, { box: string; icon: React.ComponentType<{ className?: string }> }> = {
  success: { box: "border-brand-200 bg-brand-50 text-brand-900", icon: CheckCircle2 },
  error: { box: "border-red-200 bg-red-50 text-red-800", icon: AlertTriangle },
  info: { box: "border-line bg-surface text-ink", icon: Info },
};

let nextId = 1;

/** Hosts the app-wide toast stack (top-right) and exposes `useToast()` to show messages. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);

  const show = useCallback(
    (kind: ToastKind, message: string, durationMs = 4000) => {
      if (!message) return;
      const id = nextId++;
      setToasts((current) => [...current, { id, kind, message }]);
      // A duration of 0 keeps the toast until the user dismisses it (e.g. one-time credentials).
      if (durationMs > 0) window.setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss]
  );

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, durationMs) => show("success", message, durationMs),
      error: (message, durationMs) => show("error", message, durationMs),
      info: (message, durationMs) => show("info", message, durationMs),
    }),
    [show]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed right-4 top-4 z-[70] flex w-[min(92vw,22rem)] flex-col gap-2">
        {toasts.map((toast) => {
          const { box, icon: Icon } = STYLES[toast.kind];
          return (
            <div key={toast.id} role="status" className={cn("pointer-events-auto flex items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-lg", box)}>
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="min-w-0 flex-1 break-words">{toast.message}</p>
              <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss" className="rounded p-0.5 opacity-70 hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}

type ActionStateLike = { ok: boolean; message?: string; error?: string } | null | undefined;

/**
 * Shows a server-action result as a toast (success or error) exactly once per
 * new state object. Pair with removing the form's inline message panels.
 */
export function useActionToast(
  state: ActionStateLike,
  options?: { successMessage?: string; onSuccess?: () => void; keepOpen?: boolean }
) {
  const toast = useToast();
  const closeModal = useModalClose();
  const handledState = useRef<unknown>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!state || state === handledState.current) return;
    handledState.current = state;
    if (state.ok) {
      toast.success(optionsRef.current?.successMessage ?? state.message ?? "Done");
      optionsRef.current?.onSuccess?.();
      if (!optionsRef.current?.keepOpen) closeModal?.();
    } else {
      toast.error(state.error || "Something went wrong");
    }
  }, [state, toast, closeModal]);
}

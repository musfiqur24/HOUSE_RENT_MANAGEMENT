"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type ModalSize = "sm" | "md" | "lg" | "xl";

const SIZES: Record<ModalSize, string> = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

/**
 * Accessible dialog used for every submission form.
 * The trigger stays on the page; the form is only mounted while open.
 */
export function Modal({
  trigger,
  title,
  description,
  children,
  size = "md",
  triggerVariant = "primary",
  triggerClassName,
  triggerLabel,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
  size?: ModalSize;
  triggerVariant?: "primary" | "secondary" | "danger" | "ghost" | "plain";
  triggerClassName?: string;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const triggerButton =
    triggerVariant === "plain" ? (
      <button type="button" onClick={() => setOpen(true)} aria-label={triggerLabel} className={triggerClassName}>
        {trigger}
      </button>
    ) : (
      <Button type="button" variant={triggerVariant} onClick={() => setOpen(true)} className={triggerClassName}>
        {trigger}
      </Button>
    );

  return (
    <>
      {triggerButton}
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 overflow-y-auto" role="presentation">
            <div className="modal-overlay fixed inset-0 bg-slate-950/45 backdrop-blur-sm" onClick={() => setOpen(false)} />
            <div className="relative flex min-h-full items-start justify-center p-4 pt-[8vh] sm:pt-[10vh]">
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-title"
                aria-describedby={description ? "modal-description" : undefined}
                tabIndex={-1}
                className={cn(
                  "modal-panel relative w-full rounded-2xl border border-slate-200/80 bg-white shadow-[0_24px_80px_-24px_rgba(15,23,42,0.45)] outline-none",
                  SIZES[size]
                )}
              >
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
                  <div>
                    <h2 id="modal-title" className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
                    {description && <p id="modal-description" className="mt-0.5 text-sm text-slate-500">{description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close dialog"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="max-h-[calc(100vh-16rem)] overflow-y-auto px-5 py-4">{children}</div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

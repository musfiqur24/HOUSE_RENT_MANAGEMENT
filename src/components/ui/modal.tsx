"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type ModalSize = "sm" | "md" | "lg" | "xl" | "form";

const SIZES: Record<ModalSize, string> = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  form: "max-w-[480px]",
};

const ModalCloseContext = createContext<(() => void) | null>(null);

/** Close function of the enclosing Modal, or null when used outside one. */
export function useModalClose() {
  return useContext(ModalCloseContext);
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible dialog used for every submission form.
 * The trigger stays on the page; the form is only mounted while open.
 * Portaled to body, focus-trapped, and closable with Esc / × / backdrop.
 * Pass `dirty` to ask before discarding unsaved changes.
 */
export function Modal({
  trigger,
  title,
  description,
  children,
  footer,
  size = "md",
  triggerVariant = "primary",
  triggerClassName,
  triggerLabel,
  sheetOnMobile = false,
  dirty = false,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger?: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode | ((helpers: { close: () => void }) => React.ReactNode);
  size?: ModalSize;
  triggerVariant?: "primary" | "secondary" | "danger" | "ghost" | "plain";
  triggerClassName?: string;
  triggerLabel?: string;
  sheetOnMobile?: boolean;
  dirty?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (value: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(value);
    onOpenChange?.(value);
  };
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setConfirmDiscard(false);
    triggerRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }, []);

  const requestClose = useCallback(() => {
    if (dirty) setConfirmDiscard(true);
    else close();
  }, [dirty, close]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Focus the first field rather than the close button.
    const timer = window.setTimeout(() => {
      const fields = panelRef.current?.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'
      );
      (fields?.[0] || panelRef.current)?.focus();
    }, 30);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      requestClose();
      return;
    }
    if (event.key !== "Tab" || !panelRef.current) return;
    const nodes = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => node.offsetParent !== null);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const triggerButton = (
    <span ref={triggerRef}>
      {triggerVariant === "plain" ? (
        <button type="button" onClick={() => setOpen(true)} aria-label={triggerLabel} className={triggerClassName}>
          {trigger}
        </button>
      ) : (
        <Button type="button" variant={triggerVariant} onClick={() => setOpen(true)} className={triggerClassName} aria-label={triggerLabel}>
          {trigger}
        </Button>
      )}
    </span>
  );

  return (
    <ModalCloseContext.Provider value={close}>
    <>
      {trigger !== undefined && triggerButton}
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 overflow-y-auto" role="presentation">
            <div className="modal-overlay fixed inset-0 bg-slate-950/45 backdrop-blur-sm" onClick={requestClose} />
            <div
              className={cn(
                "relative flex min-h-full justify-center p-4 pt-[8vh] sm:pt-[10vh]",
                sheetOnMobile ? "items-end p-0 sm:items-start sm:p-4" : "items-start"
              )}
            >
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-title"
                aria-describedby={description ? "modal-description" : undefined}
                tabIndex={-1}
                onKeyDown={onKeyDown}
                className={cn(
                  "modal-panel relative w-full rounded-2xl border border-line bg-surface text-left shadow-[0_24px_80px_-24px_rgba(47,38,31,0.45)] outline-none",
                  sheetOnMobile && "max-sm:max-h-[85vh] max-sm:rounded-b-none max-sm:border-b-0",
                  SIZES[size]
                )}
              >
                <div className="flex items-start justify-between gap-4 border-b border-line/70 px-5 py-4 text-left">
                  <div className="min-w-0">
                    <h2 id="modal-title" className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
                    {description && <p id="modal-description" className="mt-0.5 text-sm text-slate-500">{description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={requestClose}
                    aria-label="Close dialog"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className={cn("overflow-y-auto px-5 py-4 text-left", sheetOnMobile ? "max-h-[calc(85vh-8rem)] sm:max-h-[calc(100vh-16rem)]" : "max-h-[calc(100vh-16rem)]")}>
                  {children}
                </div>
                {footer && (
                  <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
                    {typeof footer === "function" ? footer({ close: requestClose }) : footer}
                  </div>
                )}

                {confirmDiscard && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/85 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-4 text-center shadow-lg">
                      <p className="font-medium">Discard unsaved changes?</p>
                      <p className="mt-1 text-sm text-ink-muted">Your edits won&apos;t be saved.</p>
                      <div className="mt-3 flex justify-center gap-2">
                        <Button type="button" variant="secondary" onClick={() => setConfirmDiscard(false)}>Keep editing</Button>
                        <Button type="button" variant="danger" onClick={close}>Discard</Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
    </ModalCloseContext.Provider>
  );
}

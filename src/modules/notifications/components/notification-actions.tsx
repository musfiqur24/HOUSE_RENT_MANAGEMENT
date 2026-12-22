"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { CheckCheck, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

/** Marks a notification read (if needed) and navigates to its deep link. */
export function NotificationOpenButton({
  id,
  link,
  unread,
  children,
}: {
  id: string;
  link: string | null;
  unread: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  const open = () => {
    startTransition(() => {
      void (async () => {
        setBusy(true);
        try {
          if (unread) {
            await fetch("/api/notifications", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id }),
            });
          }
          if (link) router.push(link);
          else router.refresh();
        } finally {
          setBusy(false);
        }
      })();
    });
  };

  return (
    <button type="button" onClick={open} disabled={busy || pending} className="w-full text-left">
      {busy || pending ? <span className="sr-only">Loading</span> : null}
      {children}
    </button>
  );
}

export function MarkReadButton({ id }: { id: string }) {
  const router = useRouter();
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      aria-label={t("notifications.markRead")}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await fetch("/api/notifications", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id }),
          });
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}
      className="rounded-md p-1.5 text-brand-700 hover:bg-brand-50"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
    </button>
  );
}

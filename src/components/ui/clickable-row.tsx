"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Table row that navigates on click (or Enter) while leaving nested links,
 * buttons and forms to their own behavior.
 */
export function ClickableRow({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const open = (event: React.MouseEvent | React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest("a,button,form,input,select,textarea,label,[role='button']")) return;
    router.push(href);
  };
  return (
    <tr
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === "Enter") open(event);
      }}
      tabIndex={0}
      className={cn("cursor-pointer transition hover:bg-slate-50/80 focus-visible:bg-slate-50 focus-visible:outline-none", className)}
    >
      {children}
    </tr>
  );
}

/** Card equivalent of ClickableRow: the whole card navigates, its buttons still work. */
export function ClickableCard({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const open = (event: React.MouseEvent | React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest("a,button,form,input,select,textarea,label,[role='button']")) return;
    router.push(href);
  };
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === "Enter") open(event);
      }}
      className={cn("cursor-pointer", className)}
    >
      {children}
    </div>
  );
}

import { cn } from "@/lib/utils";

/**
 * Sticky action bar for forms rendered inside a Modal body: the submit button
 * stays visible at the bottom while the rest of the form scrolls.
 */
export function FormActions({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 -mx-5 -mb-4 mt-2 flex items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3",
        className
      )}
    >
      {children}
    </div>
  );
}

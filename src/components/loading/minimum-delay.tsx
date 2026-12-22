/**
 * Server component that keeps its children hidden for at least `ms`.
 * Used inside a Suspense boundary so a fast page still shows its skeleton for
 * a moment instead of flashing. Slow pages are unaffected (no extra delay).
 */
export async function MinimumDelay({ ms = 200, children }: { ms?: number; children: React.ReactNode }) {
  await new Promise((resolve) => setTimeout(resolve, ms));
  return children;
}

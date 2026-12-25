/** Pure helpers for blocking duplicate payment transaction references. */

export const BLOCKING_TRANSACTION_STATUSES = ["PENDING_CONFIRMATION", "CONFIRMED"] as const;

/** Trims, uppercases and removes whitespace/hyphens so " txn 123-Ab " and "TXN123AB" compare equal. */
export function normalizeTransactionReference(reference?: string | null): string {
  if (!reference) return "";
  return reference.trim().toUpperCase().replace(/[\s-]+/g, "");
}

export type TransactionCandidate = {
  method?: string | null;
  reference?: string | null;
  referenceNormalized?: string | null;
  status?: string | null;
};

/** True when a pending/confirmed payment for the same method already carries this normalised reference. */
export function isDuplicateTransaction(
  candidates: TransactionCandidate[],
  method: string,
  normalizedReference: string
): boolean {
  if (!normalizedReference) return false;
  const wantedMethod = method.trim().toUpperCase();
  return candidates.some((candidate) => {
    if ((candidate.method || "").trim().toUpperCase() !== wantedMethod) return false;
    if (!(BLOCKING_TRANSACTION_STATUSES as readonly string[]).includes(candidate.status || "")) return false;
    const existing = candidate.referenceNormalized || normalizeTransactionReference(candidate.reference);
    return existing === normalizedReference;
  });
}

/** MongoDB duplicate-key error (unique index violation). */
export function isDuplicateKeyError(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { code?: number }).code === 11000;
}

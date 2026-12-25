/** Shared limits/types for tenant documents uploaded from the web or mobile clients. */
export const TENANT_DOCUMENT_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export const MAX_TENANT_DOCUMENTS = 5;
export const MAX_TENANT_DOCUMENT_TOTAL_BYTES = 10 * 1024 * 1024; // 10 MB across all files
export const TENANT_DOCUMENT_ACCEPT = TENANT_DOCUMENT_TYPES.join(",");

export function isImageDocumentType(type?: string | null) {
  return Boolean(type && type.startsWith("image/"));
}

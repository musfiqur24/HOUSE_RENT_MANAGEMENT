import { apiRequest, uploadFile, type UploadFile } from "@/lib/apiClient";
import type { AnnouncementDto, InvoiceDto, PaymentDto, StatementMonth, StatementSummary } from "@/types/api";

export type ApiPage<T> = { items: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number } };

export type TenantMe = {
  user: { id: string; name: string; email: string; phone: string; locale: "en" | "bn"; mustChangePassword: boolean };
  profile: { fullName?: string; phone?: string; email?: string; address?: string; occupation?: string; familyMembers?: number } | null;
  apartment: { id: string; unitCode: string; building: string } | null;
  lease: { tenancyId: string; startDate: string; endDate?: string; leaseEndDate?: string; status: string; monthlyRent: number; deposit: number };
};

export type TenantTenancy = {
  tenancyId: string;
  status: string;
  startDate: string;
  endDate?: string;
  leaseEndDate?: string;
  monthlyRent: number;
  deposit: number;
  billingDay: number;
  dueDay: number;
  chargeTemplate: { name: string; amount: number; type: string }[];
  manager: { name: string; phone: string; email: string } | null;
  apartment: { id: string; unitCode: string; bedrooms: number; bathrooms: number; sizeSqft?: number; building: string; floor: string } | null;
};

export type TenantSummary = StatementSummary & {
  totalDue: number;
  nextDueDate: string | null;
  nextDueAmount: number;
  unpaidMonths: number;
  rent: number;
  charges: { name: string; amount: number; type: string }[];
  pendingCount: number;
  pendingAmount: number;
  latestAnnouncement: { title: string; body: string; fallback: boolean } | null;
};

export type LedgerEntryDto = {
  _id: string;
  date: string;
  type: string;
  debit: number;
  credit: number;
  runningBalance: number;
  note?: string;
  refType?: string;
};

export type StatementResponse = {
  summary: StatementSummary;
  months: StatementMonth[];
  ledger: LedgerEntryDto[];
  ledgerSummary: { debit: number; credit: number; closingBalance: number };
  meta: { page: number; pageSize: number; total: number; totalPages: number };
};

export type TenantPaymentDto = PaymentDto & { note?: string };

export type PaymentStartResult =
  | { mode: "ONLINE"; orderId: string; checkoutUrl: string; returnDeepLink: string }
  | { mode: "CLAIM"; paymentId: string; status: string };

export type PaymentStartInput = {
  mode: "ONLINE" | "CLAIM";
  amount: number;
  method?: "CASH" | "BANK" | "MOBILE_WALLET" | "ONLINE";
  invoiceId?: string;
  transactionId?: string;
  paidAt?: string;
  note?: string;
  proofUrl?: string;
  idempotencyKey: string;
};

export type MaintenanceDto = {
  _id: string;
  title: string;
  description: string;
  status: string;
  photos: { url: string; name?: string; type?: string; size?: number }[];
  replies: { authorRole: string; body: string; at: string }[];
  acknowledgedAt?: string;
  completedAt?: string;
  createdAt: string;
};

export const tenantApi = {
  me: () => apiRequest<TenantMe>("/api/mobile/v1/me"),
  updateMe: (body: Record<string, unknown>) => apiRequest<TenantMe>("/api/mobile/v1/me", { method: "PATCH", body }),
  tenancy: () => apiRequest<TenantTenancy>("/api/mobile/v1/me/tenancy"),
  summary: () => apiRequest<TenantSummary>("/api/mobile/v1/me/summary"),
  invoices: (page = 1) => apiRequest<ApiPage<InvoiceDto>>(`/api/mobile/v1/me/invoices?page=${page}&pageSize=20`),
  invoice: (id: string) => apiRequest<InvoiceDto & { paidFromAdvance: number; allocations: { id: string; source: string; amount: number; receiptNo?: string; paidAt?: string; method?: string }[] }>(`/api/mobile/v1/me/invoices/${id}`),
  statement: (page = 1, filters: { type?: string; from?: string; to?: string } = {}) => {
    const params = new URLSearchParams({ page: String(page), pageSize: "25" });
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    return apiRequest<StatementResponse>(`/api/mobile/v1/me/statement?${params.toString()}`);
  },
  payments: (page = 1) => apiRequest<ApiPage<TenantPaymentDto>>(`/api/mobile/v1/me/payments?page=${page}&pageSize=20`),
  payment: (id: string) => apiRequest<TenantPaymentDto & { allocations: { invoiceId: string; amount: number; source?: string }[] }>(`/api/mobile/v1/me/payments/${id}`),
  pay: (body: PaymentStartInput) => apiRequest<PaymentStartResult>("/api/mobile/v1/me/payments", { method: "POST", body }),
  gatewayStatus: (orderId: string) =>
    apiRequest<{ state: string; paymentId: string | null; receiptNo: string | null }>(`/api/mobile/v1/me/payments/status?orderId=${encodeURIComponent(orderId)}`),
  announcements: () => apiRequest<AnnouncementDto[]>("/api/mobile/v1/me/announcements"),
  announcement: (id: string) => apiRequest<AnnouncementDto>(`/api/mobile/v1/me/announcements/${id}`),
  uploadProof: (file: UploadFile) => uploadFile<{ url: string; name: string; size: number; type: string }>("/api/mobile/v1/me/uploads", file),
  maintenance: () => apiRequest<MaintenanceDto[]>("/api/mobile/v1/me/maintenance"),
  maintenanceRequest: (id: string) => apiRequest<MaintenanceDto>(`/api/mobile/v1/me/maintenance/${id}`),
  createMaintenance: (body: { title: string; description: string; photos: { url: string; name?: string; type?: string; size?: number }[] }) =>
    apiRequest<MaintenanceDto>("/api/mobile/v1/me/maintenance", { method: "POST", body }),
  replyMaintenance: (id: string, body: { body: string }) =>
    apiRequest<MaintenanceDto>(`/api/mobile/v1/me/maintenance/${id}/replies`, { method: "POST", body }),
};

export function newIdempotencyKey() {
  return `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

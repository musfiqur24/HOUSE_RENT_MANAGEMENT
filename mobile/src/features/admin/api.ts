import { apiRequest } from "@/lib/apiClient";

export type ApiPage<T> = { items: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number } };

export type AdminDashboard = {
  kpis: {
    expected: number;
    collected: number;
    outstanding: number;
    collectionRate: number;
    occupancy: number;
    vacant: number;
    tenantsWithArrears: number;
    creditHeld: number;
    units: number;
    occupied: number;
  };
  monthly: { key: string; label: string; expected: number; collected: number; lastYear: number }[];
  byBuilding: { name: string; collected: number }[];
  methods: { method: string; amount: number; count: number }[];
  aging: { bucket: string; amount: number; count: number }[];
  recentPayments: { id: string; receiptNo?: string; tenant: string; unit: string; amount: number; paidAt: string; method: string }[];
  pendingClaims: { id: string; tenant: string; unit: string; amount: number; paidAt: string; method: string }[];
  topOverdue: { tenancyId: string; tenant: string; unit: string; building: string; outstanding: number }[];
  leasesEnding: { tenancyId: string; tenant: string; unit: string; leaseEndDate: string }[];
};

export type AdminPayment = {
  id: string;
  tenancyId: string;
  tenant: string;
  phone: string;
  unit: string;
  amount: number;
  method: string;
  status: string;
  receiptNo?: string;
  reference?: string;
  paidAt: string;
  source?: string;
  proofUrl?: string;
  creditAmount: number;
};

export type AdminPaymentDetail = AdminPayment & {
  note?: string;
  allocations: { id: string; invoiceId: string; period: string; amount: number; source: string }[];
  openInvoices: { id: string; period: string; dueDate?: string; balance: number; total: number; paidAmount: number }[];
};

export type AdminTenant = {
  id: string;
  tenant: string;
  phone: string;
  unit: string;
  building: string;
  status: string;
  startDate: string;
  leaseEndDate?: string;
  monthlyRent: number;
};

export type AdminTenantDetail = {
  id: string;
  tenant: string;
  phone: string;
  email: string;
  nationalIdLast4: string;
  unit: string;
  building: string;
  status: string;
  startDate: string;
  endDate?: string;
  leaseEndDate?: string;
  monthlyRent: number;
  deposit: number;
  summary: {
    totalBilled: number;
    totalPaid: number;
    outstanding: number;
    credit: number;
    monthsOverdue: number;
    maxDaysOverdue: number;
    lastPaymentAt?: string;
  };
  months: { period: string; invoiceId: string; billed: number; paid: number; balance: number; status: string; dueDate?: string; paidOn?: string; allocations: { receiptNo?: string; amount: number; source: string }[] }[];
  ledger: { _id: string; date: string; type: string; debit: number; credit: number; runningBalance: number; note?: string }[];
};

export type AdminApartment = { id: string; unitCode: string; building: string; status: string; bedrooms: number; bathrooms: number; defaultRent: number };
export type AdminApartmentDetail = {
  id: string;
  unitCode: string;
  building: string;
  floor: string;
  status: string;
  bedrooms: number;
  bathrooms: number;
  defaultRent: number;
  tenancies: { id: string; tenant: string; status: string; startDate: string; endDate?: string; monthlyRent: number }[];
  focusTenancyId: string | null;
  summary: AdminTenantDetail["summary"] | null;
  months: AdminTenantDetail["months"];
};

export type ReportDefinitionDto = { id: string; title: string; description: string; filters: string[]; landscape: boolean; requires: string[] };
export type ReportResultDto = {
  definition: { id: string; columns: { key: string; labelKey: string; kind?: string; align?: string }[]; landscape?: boolean };
  query: Record<string, unknown>;
  rows: Record<string, unknown>[];
  totals: Record<string, unknown> | null;
  totalRows: number;
  page: number;
  pageSize: number;
};

const qs = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const adminApi = {
  dashboard: (params: { buildingId?: string; from?: string; to?: string } = {}) => apiRequest<AdminDashboard>(`/api/mobile/v1/admin/dashboard${qs(params)}`),
  buildings: () => apiRequest<{ id: string; name: string }[]>("/api/mobile/v1/admin/buildings"),
  payments: (params: { page?: number; status?: string; tenancyId?: string } = {}) => apiRequest<ApiPage<AdminPayment>>(`/api/mobile/v1/admin/payments${qs({ page: params.page ?? 1, pageSize: 20, status: params.status, tenancyId: params.tenancyId })}`),
  payment: (id: string) => apiRequest<AdminPaymentDetail>(`/api/mobile/v1/admin/payments/${id}`),
  recordPayment: (body: Record<string, unknown>) => apiRequest<{ id: string; receiptNo?: string; creditAmount: number }>("/api/mobile/v1/admin/payments", { method: "POST", body }),
  approvePayment: (id: string, allocations?: { invoiceId: string; amount: number }[]) =>
    apiRequest<{ id: string; status: string; receiptNo?: string }>(`/api/mobile/v1/admin/payments/${id}/approve`, { method: "POST", body: { allocations } }),
  rejectPayment: (id: string, reason?: string) => apiRequest<{ id: string; status: string }>(`/api/mobile/v1/admin/payments/${id}/reject`, { method: "POST", body: { reason } }),
  tenants: (params: { page?: number; q?: string; buildingId?: string } = {}) => apiRequest<ApiPage<AdminTenant>>(`/api/mobile/v1/admin/tenants${qs({ page: params.page ?? 1, pageSize: 20, q: params.q, buildingId: params.buildingId })}`),
  tenant: (id: string) => apiRequest<AdminTenantDetail>(`/api/mobile/v1/admin/tenants/${id}`),
  apartments: (params: { page?: number; q?: string; buildingId?: string } = {}) => apiRequest<ApiPage<AdminApartment>>(`/api/mobile/v1/admin/apartments${qs({ page: params.page ?? 1, pageSize: 20, q: params.q, buildingId: params.buildingId })}`),
  apartment: (id: string) => apiRequest<AdminApartmentDetail>(`/api/mobile/v1/admin/apartments/${id}`),
  announcements: (page = 1) => apiRequest<ApiPage<{ id: string; titleEn: string; titleBn: string; bodyEn: string; bodyBn: string; publishAt: string; expiresAt?: string; sendSms: boolean }>>(`/api/mobile/v1/admin/announcements?page=${page}&pageSize=20`),
  createAnnouncement: (body: Record<string, unknown>) => apiRequest<{ id: string; publishAt: string }>("/api/mobile/v1/admin/announcements", { method: "POST", body }),
  reports: () => apiRequest<ReportDefinitionDto[]>("/api/mobile/v1/admin/reports"),
  report: (type: string, params: Record<string, string | number | undefined> = {}) => apiRequest<ReportResultDto>(`/api/mobile/v1/admin/reports/${type}${qs(params)}`),
  reportPdfPath: (type: string, params: Record<string, string | number | undefined> = {}) => `/api/mobile/v1/admin/reports/${type}/pdf${qs(params)}`,
  notifications: (page = 1) => apiRequest<{ items: Record<string, unknown>[]; unread: number; meta: ApiPage<unknown>["meta"] }>(`/api/mobile/v1/admin/notifications?page=${page}&pageSize=30`),
};

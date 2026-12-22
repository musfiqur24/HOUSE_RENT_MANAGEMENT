export type Role = "TENANT" | "ADMIN" | "SUPER_ADMIN";

export type AuthUser = {
  id: string;
  role: Role;
  name: string;
  phone: string;
  locale: "en" | "bn";
  mustChangePassword: boolean;
  tenancyId?: string;
  tenantProfileId?: string;
};

export type TokenResponse = {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  refreshExpiresAt: string;
  user: AuthUser;
};

export type ApiMeta = { page?: number; pageSize?: number; total?: number; totalPages?: number };
export type ApiSuccess<T> = { ok: true; data: T; meta?: ApiMeta };
export type ApiFailure = { ok: false; error: { code: string; message: string; details?: { path: string; message: string }[] } };
export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

export type InvoiceDto = {
  id: string;
  period: string;
  invoiceNo?: string;
  status: string;
  total: number;
  paidAmount: number;
  balance: number;
  dueDate?: string;
  daysOverdue: number;
  lineItems: { name: string; amount: number; type?: string }[];
};

export type StatementMonth = {
  period: string;
  invoiceId: string;
  invoiceNo?: string;
  billed: number;
  paid: number;
  balance: number;
  status: string;
  dueDate?: string;
  paidOn?: string;
  allocations: { receiptNo?: string; amount: number; paymentId?: string; source: string; paidAt?: string }[];
};

export type StatementSummary = {
  totalBilled: number;
  totalPaid: number;
  outstanding: number;
  credit: number;
  monthsOverdue: number;
  maxDaysOverdue: number;
  lastPaymentAt?: string;
};

export type PaymentDto = {
  id: string;
  amount: number;
  method: string;
  status: string;
  receiptNo?: string;
  reference?: string;
  paidAt: string;
  source?: string;
  note?: string;
  creditAmount: number;
  allocations: { invoiceId: string; period?: string; amount: number; source?: string }[];
};

export type NotificationDto = {
  _id: string;
  type: string;
  title: string;
  body?: string;
  titleKey?: string;
  bodyKey?: string;
  params?: Record<string, string | number>;
  link?: string;
  isRead: boolean;
  createdAt: string;
};

export type AnnouncementDto = { id: string; title: string; body: string; fallback: boolean; publishAt: string; expiresAt?: string };

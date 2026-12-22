import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "./api";

export function useAdminDashboard(params: { buildingId?: string; from?: string; to?: string } = {}) {
  return useQuery({ queryKey: ["admin", "dashboard", params], queryFn: () => adminApi.dashboard(params) });
}

export function useAdminBuildings() {
  return useQuery({ queryKey: ["admin", "buildings"], queryFn: adminApi.buildings });
}

export function useAdminPayments(params: { page?: number; status?: string; tenancyId?: string } = {}) {
  return useQuery({ queryKey: ["admin", "payments", params], queryFn: () => adminApi.payments(params) });
}

export function useAdminPayment(id: string) {
  return useQuery({ queryKey: ["admin", "payment", id], queryFn: () => adminApi.payment(id), enabled: !!id });
}

export function useAdminTenants(params: { page?: number; q?: string; buildingId?: string } = {}) {
  return useQuery({ queryKey: ["admin", "tenants", params], queryFn: () => adminApi.tenants(params) });
}

export function useAdminTenant(id: string) {
  return useQuery({ queryKey: ["admin", "tenant", id], queryFn: () => adminApi.tenant(id), enabled: !!id });
}

export function useAdminApartments(params: { page?: number; q?: string; buildingId?: string } = {}) {
  return useQuery({ queryKey: ["admin", "apartments", params], queryFn: () => adminApi.apartments(params) });
}

export function useAdminApartment(id: string) {
  return useQuery({ queryKey: ["admin", "apartment", id], queryFn: () => adminApi.apartment(id), enabled: !!id });
}

export function useReportDefinitions() {
  return useQuery({ queryKey: ["admin", "report-definitions"], queryFn: adminApi.reports, staleTime: 5 * 60_000 });
}

export function useAdminReport(type: string, params: Record<string, string | number | undefined> = {}) {
  return useQuery({ queryKey: ["admin", "report", type, params], queryFn: () => adminApi.report(type, params), enabled: !!type });
}

export function useAdminAnnouncements(page = 1) {
  return useQuery({ queryKey: ["admin", "announcements", page], queryFn: () => adminApi.announcements(page) });
}

export function useCreateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => adminApi.createAnnouncement(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "announcements"] }),
  });
}

export function useRecordPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => adminApi.recordPayment(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "payments"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
  });
}

export function useApprovePayment() {  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, allocations }: { id: string; allocations?: { invoiceId: string; amount: number }[] }) => adminApi.approvePayment(id, allocations),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "payments"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useRejectPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => adminApi.rejectPayment(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "payments"] }),
  });
}

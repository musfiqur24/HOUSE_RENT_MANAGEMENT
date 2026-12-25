import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tenantApi, type PaymentStartInput } from "./api";

export function useTenantMe() {
  return useQuery({ queryKey: ["tenant", "me"], queryFn: tenantApi.me });
}

export function useTenantTenancy() {
  return useQuery({ queryKey: ["tenant", "tenancy"], queryFn: tenantApi.tenancy });
}

export function useTenantSummary() {
  return useQuery({ queryKey: ["tenant", "summary"], queryFn: tenantApi.summary, refetchInterval: 60_000 });
}

export function useInfiniteInvoices() {
  return useInfiniteQuery({
    queryKey: ["tenant", "invoices"],
    queryFn: ({ pageParam }) => tenantApi.invoices(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
}

export function useTenantInvoice(id: string) {
  return useQuery({ queryKey: ["tenant", "invoice", id], queryFn: () => tenantApi.invoice(id), enabled: !!id });
}

export function useTenantStatement(filters: { type?: string; from?: string; to?: string } = {}) {
  return useInfiniteQuery({
    queryKey: ["tenant", "statement", filters],
    queryFn: ({ pageParam }) => tenantApi.statement(pageParam, filters),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
}

export function useInfinitePayments() {
  return useInfiniteQuery({
    queryKey: ["tenant", "payments"],
    queryFn: ({ pageParam }) => tenantApi.payments(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
}

export function useAnnouncements() {
  return useQuery({ queryKey: ["tenant", "announcements"], queryFn: tenantApi.announcements });
}

export function usePay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PaymentStartInput) => tenantApi.pay(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tenant", "payments"] });
      void queryClient.invalidateQueries({ queryKey: ["tenant", "summary"] });
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tenantApi.updateMe,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tenant", "me"] }),
  });
}

export function useMaintenanceRequests() {
  return useQuery({ queryKey: ["tenant", "maintenance"], queryFn: tenantApi.maintenance });
}

export function useMaintenanceRequest(id: string) {
  return useQuery({ queryKey: ["tenant", "maintenance", id], queryFn: () => tenantApi.maintenanceRequest(id), enabled: !!id });
}

export function useCreateMaintenance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tenantApi.createMaintenance,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["tenant", "maintenance"] }),
  });
}

export function useReplyMaintenance(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { body: string }) => tenantApi.replyMaintenance(id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tenant", "maintenance"] });
      void queryClient.invalidateQueries({ queryKey: ["tenant", "maintenance", id] });
    },
  });
}

import { apiRequest } from "@/lib/apiClient";
import type { NotificationDto } from "@/types/api";

export type NotificationPage = { items: NotificationDto[]; unread: number; meta?: { page: number; pageSize: number; total: number; totalPages: number } };

export const notificationsApi = {
  list: (role: string, page = 1) =>
    apiRequest<NotificationPage>(
      `${role === "TENANT" ? "/api/mobile/v1/me/notifications" : "/api/mobile/v1/admin/notifications"}?page=${page}&pageSize=30`
    ),
  markRead: (id: string) => apiRequest<{ ok: boolean }>(`/api/mobile/v1/me/notifications/${id}/read`, { method: "POST" }),
  markAll: () => apiRequest<{ updated: number }>("/api/mobile/v1/me/notifications/read-all", { method: "POST" }),
};

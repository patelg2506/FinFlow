import apiClient from "../../services/apiClient";

export async function fetchNotifications({ page = 1, unread = false, signal } = {}) {
  const result = await apiClient.get("/notifications", {
    params: { page, limit: 20, unread }, signal,
  });
  return result.data.data;
}
export async function markNotificationRead(id, signal) {
  return (await apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`, {}, { signal })).data.data;
}
export async function markAllNotificationsRead(signal) {
  return (await apiClient.patch("/notifications/read-all", {}, { signal })).data.data;
}

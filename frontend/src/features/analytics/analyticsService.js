import apiClient from "../../services/apiClient";

export async function getAnalyticsOverview(filters, signal) {
  const response = await apiClient.get("/analytics/overview", { params: filters, signal });
  return response.data.data;
}

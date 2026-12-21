
import apiClient from "../../services/apiClient";

export const getUsers = async (params, signal) => {
  const response = await apiClient.get("/admin/users", {
    params,
    signal,
  });

  return response.data;
};

export const getUserById = async (id) => {
  const response = await apiClient.get(`/admin/users/${id}`);

  return response.data;
};

export const getAdminStats = async () => {
  const response = await apiClient.get("/admin/stats");

  return response.data;
};

export const updateUserStatus = async (id, status) => {
  const response = await apiClient.patch(
    `/admin/users/${id}/status`,
    { status }
  );

  return response.data;
};

export const updateUserRole = async (id, role) => {
  const response = await apiClient.patch(
    `/admin/users/${id}/role`,
    { role }
  );

  return response.data;
};

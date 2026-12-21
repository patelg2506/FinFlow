
import apiClient from "../../services/apiClient";

export const registerUser = async (userData) => {
  const response = await apiClient.post(
    "/auth/register",
    userData
  );

  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await apiClient.post(
    "/auth/login",
    credentials
  );

  return response.data.data ?? response.data;
};

export const refreshAccessToken = async () => {
  const response = await apiClient.post(
    "/auth/refresh"
  );

  return response.data.data ?? response.data;
};

export const getCurrentUser = async () => {
  const response = await apiClient.get("/auth/me");

  return (
    response.data.data?.user ??
    response.data.user ??
    response.data.data
  );
};

export const logoutUser = async () => {
  const response = await apiClient.post(
    "/auth/logout"
  );

  return response.data;
};

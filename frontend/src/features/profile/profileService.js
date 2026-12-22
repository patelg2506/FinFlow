
import apiClient from "../../services/apiClient";

export const getMyProfile = async (signal) => {
  const response = await apiClient.get("/users/me", {
    signal,
  });

  return response.data.data;
};

export const updateMyProfile = async (profileData) => {
  const response = await apiClient.patch(
    "/users/me",
    profileData
  );

  return response.data;
};

export const changeMyPassword = async (passwordData) => {
  const response = await apiClient.patch(
    "/users/me/password",
    passwordData
  );

  return response.data;
};

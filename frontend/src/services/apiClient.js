
import axios from "axios";

import {
  setAccessToken,
  clearAuth,
} from "../features/auth/authSlice";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
});

let refreshPromise = null;
let authGeneration = 0;

export const invalidatePendingRefresh = () => {
  authGeneration += 1;
  refreshPromise = null;
};

export const requestNewAccessToken = (store) => {
  if (!refreshPromise) {
    const generation = authGeneration;

    const pending = refreshClient
      .post("/auth/refresh")
      .then((response) => {
        const data =
          response.data.data ?? response.data;

        if (!data.accessToken) {
          throw new Error("Access token not received");
        }

        if (generation !== authGeneration) {
          throw new Error("Session has changed");
        }

        store.dispatch(
          setAccessToken(data.accessToken)
        );

        return data.accessToken;
      })
      .catch((error) => {
        if (generation === authGeneration) {
          store.dispatch(clearAuth());
        }

        throw error;
      })
      .finally(() => {
        if (refreshPromise === pending) {
          refreshPromise = null;
        }
      });

    refreshPromise = pending;
  }

  return refreshPromise;
};

export const setupInterceptors = (store) => {
  const excludedUrls = [
    "/auth/login",
    "/auth/2fa/login/verify",
    "/auth/register",
    "/auth/refresh",
    "/auth/logout",
  ];

  const isExcluded = (url = "") =>
    excludedUrls.some((path) =>
      url.split("?")[0].endsWith(path)
    );

  const requestInterceptor =
    apiClient.interceptors.request.use(
      (config) => {
        const token =
          store.getState().auth.accessToken;

        config._authGeneration = authGeneration;

        if (token && !isExcluded(config.url)) {
          config.headers.Authorization =
            `Bearer ${token}`;
        }

        return config;
      },

      (error) => Promise.reject(error)
    );

  const responseInterceptor =
    apiClient.interceptors.response.use(
      (response) => response,

      async (error) => {
        const originalRequest = error.config;

        if (
          !originalRequest ||
          error.response?.status !== 401 ||
          isExcluded(originalRequest.url) ||
          originalRequest._retry ||
          originalRequest.signal?.aborted ||
          originalRequest._authGeneration !== authGeneration
        ) {
          return Promise.reject(error);
        }

        originalRequest._retry = true;

        try {
          const currentToken =
            store.getState().auth.accessToken;

          const sentToken =
            originalRequest.headers.Authorization;

          // Another request may have already refreshed it.
          const newToken =
            currentToken &&
            sentToken !== `Bearer ${currentToken}`
              ? currentToken
              : await requestNewAccessToken(store);

          if (
            originalRequest._authGeneration !== authGeneration ||
            originalRequest.signal?.aborted
          ) {
            return Promise.reject(error);
          }

          originalRequest.headers.Authorization =
            `Bearer ${newToken}`;

          return apiClient(originalRequest);

        } catch (refreshError) {
          return Promise.reject(refreshError);
        }
      }
    );

  return () => {
    apiClient.interceptors.request.eject(
      requestInterceptor
    );

    apiClient.interceptors.response.eject(
      responseInterceptor
    );
  };
};

export default apiClient;


import { useEffect } from "react";

import { useStore, useSelector } from "react-redux";

import {
  setAuth,
  clearAuth,
  finishInitialization,
} from "./authSlice";

import { getCurrentUser } from "./authService";

import {
  requestNewAccessToken,
} from "../../services/apiClient";

import AppLoader from
  "../../components/common/AppLoader";

export default function AuthInitializer({
  children,
}) {
  const store = useStore();

  const isInitializing = useSelector(
    (state) => state.auth.isInitializing
  );

  useEffect(() => {
    let active = true;

    const initializeAuth = async () => {
      try {
        // Restore access token using HttpOnly cookie
        await requestNewAccessToken(store);

        if (!active) return;

        // Fetch latest user profile and role
        const user = await getCurrentUser();

        if (!active) return;

        const accessToken =
          store.getState().auth.accessToken;

        if (!user?.id || !accessToken) {
          throw new Error("Invalid session");
        }

        store.dispatch(
          setAuth({
            user,
            accessToken,
          })
        );

      } catch (error) {
        if (active) {
          store.dispatch(clearAuth());
        }
      } finally {
        if (active) {
          store.dispatch(finishInitialization());
        }
      }
    };

    initializeAuth();

    return () => {
      active = false;
    };
  }, [store]);

  if (isInitializing) {
    return <AppLoader />;
  }

  return children;
}

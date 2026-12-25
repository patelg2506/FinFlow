
import { useSelector } from "react-redux";

import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import AppLoader from
  "../components/common/AppLoader";

export default function ProtectedRoute() {
  const location = useLocation();

  const {
    user,
    accessToken,
    isAuthenticated,
    isInitializing,
  } = useSelector((state) => state.auth);

  if (isInitializing) {
    return <AppLoader />;
  }

  if (!isAuthenticated || !accessToken || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  // Unenrolled administrators can reach setup, but no other protected page.
  if (user.role === "ADMIN" && !user.mfaEnabled && location.pathname !== "/settings/security") {
    return <Navigate to="/settings/security" replace />;
  }
  return <Outlet />;
}

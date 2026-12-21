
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

  return <Outlet />;
}

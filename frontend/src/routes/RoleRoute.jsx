
import { useSelector } from "react-redux";

import {
  Navigate,
  Outlet,
} from "react-router-dom";

import AppLoader from
  "../components/common/AppLoader";

export default function RoleRoute({
  allowedRoles = [],
}) {
  const {
    user,
    isAuthenticated,
    isInitializing,
  } = useSelector((state) => state.auth);

  if (isInitializing) {
    return <AppLoader />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/403" replace />;
  }

  return <Outlet />;
}

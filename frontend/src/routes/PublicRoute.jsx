
import { useSelector } from "react-redux";
import { Navigate, Outlet } from "react-router-dom";

import { getDashboardPath } from
  "../utils/authRedirect";

import AppLoader from
  "../components/common/AppLoader";

export default function PublicRoute() {
  const {
    user,
    accessToken,
    isAuthenticated,
    isInitializing,
  } = useSelector((state) => state.auth);

  if (isInitializing) {
    return <AppLoader />;
  }

  if (isAuthenticated && accessToken && user) {
    return (
      <Navigate
        to={getDashboardPath(user.role)}
        replace
      />
    );
  }

  return <Outlet />;
}


import { useSelector } from "react-redux";
import { Navigate } from "react-router-dom";

import { getDashboardPath } from
  "../utils/authRedirect";

import AppLoader from
  "../components/common/AppLoader";

export default function HomeRedirect() {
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

  return (
    <Navigate
      to={getDashboardPath(user.role)}
      replace
    />
  );
}

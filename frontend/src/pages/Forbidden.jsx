
import { ShieldAlert, ArrowLeft } from "lucide-react";

import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

import { getDashboardPath } from
  "../utils/authRedirect";

import "./errorPages.css";

export default function Forbidden() {
  const navigate = useNavigate();

  const user = useSelector(
    (state) => state.auth.user
  );

  return (
    <div className="ff-error-page">
      <div className="ff-error-card">

        <div className="ff-error-icon forbidden">
          <ShieldAlert size={40} />
        </div>

        <span className="ff-error-code">403</span>

        <h1>Access Denied</h1>

        <p>
          You do not have the required permissions
          to access this page.
        </p>

        <button
          className="ff-error-btn"
          onClick={() =>
            navigate(
              ["USER", "ADMIN"].includes(user?.role)
                ? getDashboardPath(user.role)
                : "/login",
              { replace: true }
            )
          }
        >
          <ArrowLeft size={18} />
          Back to dashboard
        </button>

      </div>
    </div>
  );
}

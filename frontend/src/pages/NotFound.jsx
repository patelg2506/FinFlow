
import { SearchX, ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

import "./errorPages.css";

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="ff-error-page">
      <div className="ff-error-card">

        <div className="ff-error-icon not-found">
          <SearchX size={40} />
        </div>

        <span className="ff-error-code">404</span>

        <h1>Page Not Found</h1>

        <p>
          The page you are looking for does not
          exist or may have been moved.
        </p>

        <button
          className="ff-error-btn"
          onClick={() =>
            navigate("/", { replace: true })
          }
        >
          <ArrowLeft size={18} />
          Back to home
        </button>

      </div>
    </div>
  );
}

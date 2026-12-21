
import { Landmark } from "lucide-react";
import "./AppLoader.css";

export default function AppLoader({
  message = "Securing your session...",
}) {
  return (
    <div className="ff-app-loader" role="status">
      <div className="ff-loader-logo">
        <Landmark size={32} />
      </div>

      <h2>FinFlow</h2>

      <div className="ff-loader-spinner" />

      <p>{message}</p>
    </div>
  );
}

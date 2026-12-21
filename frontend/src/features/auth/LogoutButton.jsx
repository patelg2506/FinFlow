
import { useState } from "react";

import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";

import { LogOut, LoaderCircle } from "lucide-react";

import toast from "react-hot-toast";

import { logoutUser } from "./authService";
import { clearAuth } from "./authSlice";

import { invalidatePendingRefresh } from
  "../../services/apiClient";

export default function LogoutButton() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    if (loading) return;

    setLoading(true);

    invalidatePendingRefresh();

    try {
      await logoutUser();

      dispatch(clearAuth());

      toast.success("Logged out successfully");

      navigate("/login", {
        replace: true,
      });

    } catch (error) {
      toast.error(
        "Logout failed. Please try again."
      );

    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      className="ff-logout-button"
      disabled={loading}
      onClick={handleLogout}
    >
      {loading ? (
        <LoaderCircle
          size={19}
          className="ff-spin"
        />
      ) : (
        <LogOut size={19} />
      )}

      <span>
        {loading ? "Signing out..." : "Logout"}
      </span>
    </button>
  );
}


import { Menu } from "lucide-react";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import NotificationBell from "../../features/notifications/NotificationBell";

function Header({ onMenuClick }) {
  const user = useSelector((state) => state.auth.user);

  const { pathname } = useLocation();

  const initials = user?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("") || "U";

  const isAdminPage = pathname.startsWith("/admin");

  const pageTitle =
    pathname.startsWith("/admin")
      ? "Administration"
      : pathname.startsWith("/profile")
        ? "My Profile"
        : "Overview";

  return (
    <header className="top-header">
      <div className="header-left">

        <button
          type="button"
          className="menu-button"
          onClick={onMenuClick}
          aria-label="Open navigation"
        >
          <Menu size={22} />
        </button>

        <div>
          <h2>
            <h2>{pageTitle}</h2>
          </h2>

          <p>Welcome back, {user?.name || "User"}</p>
        </div>

      </div>

      <div className="header-actions">
        <NotificationBell />
        <div className="profile-menu">

          <div className="avatar">
            {initials}
          </div>

          <div className="profile-info">
            <strong>{user?.name}</strong>

            <span>
              {user?.role === "ADMIN"
                ? "Administrator"
                : "Personal Account"}
            </span>
          </div>

        </div>
      </div>

    </header>
  );
}

export default Header;

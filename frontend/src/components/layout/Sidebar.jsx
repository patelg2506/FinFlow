import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  Users,
  ChartNoAxesCombined,
  Settings,
  UserRound,
  X,
  ShieldCheck,
  Send,
  FileText
} from "lucide-react";
import { useSelector } from "react-redux";
import { NavLink } from "react-router-dom";

import LogoutButton from "../../features/auth/LogoutButton";

const navigationItems = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Admin Dashboard",
    path: "/admin",
    icon: ShieldCheck,
    roles: ["ADMIN"],
  },
  {
    label: "Wallet",
    path: "/wallet",
    icon: Wallet,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Transactions",
    path: "/transactions",
    icon: ArrowLeftRight,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Beneficiaries",
    path: "/beneficiaries",
    icon: Users,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Analytics",
    path: "/analytics",
    icon: ChartNoAxesCombined,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Settings",
    path: "/settings",
    icon: Settings,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "My Profile",
    path: "/profile",
    icon: UserRound,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Send Money",
    path: "/transfers",
    icon: Send,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Financial Overview",
    path: "/financial-overview",
    icon: ChartNoAxesCombined,
    roles: ["USER", "ADMIN"],
  },
  {
    label: "Statements",
    path: "/statements",
    icon: FileText,
    roles: ["USER", "ADMIN"]
  }
];

function Sidebar({ open, onClose }) {
  const user = useSelector((state) => state.auth.user);

  // Only display implemented pages for now.
  const implementedPaths = [
    "/dashboard",
    "/admin",
    "/profile",
    "/wallet",
    "/transactions",
    "/beneficiaries",
    "/transfers",
    "/financial-overview",
    "/statements",
  ];

  const filteredNavigation = navigationItems.filter(
    (item) =>
      item.roles.includes(user?.role) &&
      implementedPaths.includes(item.path)
  );
  return (
    <>
      <div
        className={`sidebar-overlay ${open ? "show" : ""}`}
        onClick={onClose}
      />

      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-icon">F</div>

          <div className="brand-name">
            FinFlow
            <span>Digital Banking</span>
          </div>

          <button
            className="mobile-close"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-section">
          <p className="sidebar-label">MENU</p>

          <nav className="sidebar-nav">
            {filteredNavigation.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `nav-item ${isActive ? "active" : ""}`
                  }
                >
                  <Icon size={20} />

                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-bottom">
          <div className="support-card">
            <div className="support-icon">?</div>
            <strong>Need help?</strong>
            <span>Our support team is here for you.</span>
          </div>

          <LogoutButton />
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
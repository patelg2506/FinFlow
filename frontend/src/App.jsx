
import {
  Routes,
  Route,
} from "react-router-dom";

import MainLayout from "./components/layout/MainLayout";

import ProtectedRoute from "./routes/ProtectedRoute";
import PublicRoute from "./routes/PublicRoute";
import RoleRoute from "./routes/RoleRoute";
import HomeRedirect from "./routes/HomeRedirect";

import Login from "./features/auth/Login";
import Register from "./features/auth/Register";
import AdminDashboard from "./features/admin/pages/AdminDashboard";
import WalletPage from "./features/wallet/WalletPage";
import Profile from "./features/profile/Profile";
import TransactionsPage from "./features/transactions/TransactionsPage";
import BeneficiariesPage from "./features/beneficiaries/BeneficiariesPage";
import TransfersPage from "./features/transfers/TransfersPage";
import FinancialGraphQLPage from "./features/graphql/FinancialGraphQLPage";
import AnalyticsPage from "./features/analytics/AnalyticsPage";
import StatementsPage from "./features/statements/StatementsPage";
import AdminReportsPage from "./features/adminReports/AdminReportsPage";
import AuditLogsPage from "./features/auditLogs/AuditLogsPage";
import SecurityDashboard from "./features/security/SecurityDashboard";
import SecuritySettingsPage from "./features/mfa/SecuritySettingsPage";

import Dashboard from "./pages/Dashboard";
import Forbidden from "./pages/Forbidden";
import NotFound from "./pages/NotFound";

export default function App() {
  return (
    <Routes>

      {/* Default application entry */}
      <Route path="/" element={<HomeRedirect />} />

      {/* Public pages */}
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      {/* Authenticated pages */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          {/* Regular dashboard */}
          <Route
            element={<RoleRoute allowedRoles={["USER", "ADMIN"]} />}
          >
            <Route
              path="/dashboard"
              element={<Dashboard />}
            />
            <Route
              path="/profile"
              element={<Profile />}
            />
            <Route path="/wallet" element={<WalletPage />} />
            <Route
              path="/transactions"
              element={<TransactionsPage />}
            />
            <Route
              path="/beneficiaries"
              element={<BeneficiariesPage />}
            />
            <Route
              path="/transfers"
              element={<TransfersPage />}
            />
            <Route
              path="/financial-overview"
              element={<FinancialGraphQLPage />}
            />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route
              path="/statements"
              element={<StatementsPage />}
            />
            <Route
              path="/settings/security"
              element={<SecuritySettingsPage />}
            />
          </Route>

          {/* Administrator routes */}
          <Route
            element={
              <RoleRoute allowedRoles={["ADMIN"]} />
            }
          >
            <Route
              path="/admin/dashboard"
              element={<AdminDashboard />}
            />
            <Route
              path="/admin/reports"
              element={<AdminReportsPage />}
            />
            <Route
              path="/admin/audit-logs"
              element={<AuditLogsPage />}
            />
            <Route
              path="/admin/security"
              element={<SecurityDashboard />}
            />
          </Route>

        </Route>

        <Route
          path="/403"
          element={<Forbidden />}
        />

      </Route>

      {/* Invalid URL */}
      <Route
        path="*"
        element={<NotFound />}
      />

    </Routes>
  );
}

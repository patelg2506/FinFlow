
import {
  useEffect,
  useState,
  useMemo,
} from "react";

import {
  useDispatch,
  useSelector,
} from "react-redux";

import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

import toast from "react-hot-toast";

import {
  fetchUsers,
  fetchAdminStats,
  changeUserStatus,
  changeUserRole,
} from "../adminSlice";

import AdminStats from "../components/AdminStats";
import UserTable from "../components/UserTable";
import ConfirmDialog from "../components/ConfirmDialog";

import useDebounce from "../../../hooks/useDebounce";

import "../admin.css";

export default function AdminDashboard() {
  const dispatch = useDispatch();

  const {
    users,
    stats,
    pagination,
    loading,
    statsLoading,
    actionLoading,
    error,
    statsError,
  } = useSelector((state) => state.admin);

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [confirmation, setConfirmation] =
    useState(null);

  const debouncedSearch = useDebounce(search, 500);

  const params = useMemo(() => ({
    page,
    limit,

    ...(debouncedSearch.trim() && {
      search: debouncedSearch.trim(),
    }),

    ...(role && { role }),
    ...(status && { status }),

    sortBy: "createdAt",
    sortOrder: "desc",
  }), [page, limit, debouncedSearch, role, status]);

  // Fetch dashboard statistics
  useEffect(() => {
    const request = dispatch(fetchAdminStats());

    return () => request.abort();
  }, [dispatch]);

  // Fetch users when filters or pagination change
  useEffect(() => {
    const request = dispatch(fetchUsers(params));

    return () => request.abort();
  }, [dispatch, params]);

  // Handle empty pages after an update
  useEffect(() => {
    if (
      !loading &&
      !error &&
      page > Math.max(1, pagination.totalPages)
    ) {
      setPage(Math.max(1, pagination.totalPages));
    }
  }, [
    loading,
    error,
    page,
    pagination.totalPages,
  ]);

  const handleRefresh = () => {
    dispatch(fetchUsers(params));
    dispatch(fetchAdminStats());
  };

  const handleStatusChange = (user) => {
    const newStatus =
      user.status === "ACTIVE"
        ? "BLOCKED"
        : "ACTIVE";

    setConfirmation({
      type: "status",
      user,
      value: newStatus,

      title:
        newStatus === "BLOCKED"
          ? "Block user account?"
          : "Activate user account?",

      description:
        newStatus === "BLOCKED"
          ? `${user.name} will lose access to protected APIs and their refresh sessions will be revoked.`
          : `${user.name} will be able to log in and access their account again.`,

      confirmText:
        newStatus === "BLOCKED"
          ? "Block user"
          : "Activate user",

      danger: newStatus === "BLOCKED",
    });
  };

  const handleRoleChange = (user) => {
    setConfirmation({
      type: "role",
      user,
      value: "ADMIN",

      title: "Promote to administrator?",

      description:
        `${user.name} will receive administrator permissions, including access to user management. This action cannot be reversed through the current admin API.`,

      confirmText: "Promote user",
      danger: true,
    });
  };

  const handleConfirm = async () => {
    if (!confirmation || actionLoading) return;

    try {
      const { type, user, value } = confirmation;

      const action =
        type === "status"
          ? changeUserStatus({
              id: user._id,
              status: value,
            })
          : changeUserRole({
              id: user._id,
              role: value,
            });

      const result = await dispatch(action).unwrap();

      toast.success(result.message);

      setConfirmation(null);

      handleRefresh();

    } catch (error) {
      toast.error(
        typeof error === "string"
          ? error
          : error.message || "Operation failed"
      );
    }
  };

  const firstRecord =
    pagination.totalUsers === 0
      ? 0
      : (pagination.currentPage - 1) *
          pagination.limit + 1;

  const lastRecord = Math.min(
    pagination.currentPage * pagination.limit,
    pagination.totalUsers
  );

  return (
    <main className="ff-admin-page">

      {/* Page header */}
      <header className="ff-admin-header">
        <div>
          <div className="ff-admin-eyebrow">
            <ShieldCheck size={16} />
            ADMINISTRATION
          </div>

          <h1>Admin Dashboard</h1>

          <p>
            Manage users, account status and permissions.
          </p>
        </div>

        <button
          className="ff-button primary"
          onClick={handleRefresh}
          disabled={loading || statsLoading || actionLoading}
        >
          <RefreshCw
            size={17}
            className={
              loading || statsLoading ? "ff-spin" : ""
            }
          />
          Refresh data
        </button>
      </header>

      {/* Dashboard statistics */}
      <AdminStats
        stats={stats}
        loading={statsLoading}
      />

      {statsError && (
        <div className="ff-error-message" role="alert">
          <AlertCircle size={18} />
          {statsError}
        </div>
      )}

      {/* User management */}
      <section className="ff-management-card">
        <div className="ff-section-heading">
          <h2>User Management</h2>

          <p>
            Search, filter and manage registered accounts.
          </p>
        </div>

        {/* Filters */}
        <div className="ff-filter-bar">

          <div className="ff-search-box">
            <Search size={19} />

            <input
              type="search"
              aria-label="Search users"
              placeholder="Search name or email..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            aria-label="Filter by role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All roles</option>
            <option value="USER">User</option>
            <option value="ADMIN">Admin</option>
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="BLOCKED">Blocked</option>
          </select>

          <button
            className="ff-button secondary"
            onClick={() => {
              setSearch("");
              setRole("");
              setStatus("");
              setPage(1);
            }}
          >
            Clear filters
          </button>
        </div>

        {/* Error state */}
        {error ? (
          <div className="ff-error-message" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>

            <button
              className="ff-button secondary"
              onClick={handleRefresh}
            >
              Retry
            </button>
          </div>
        ) : (
          <UserTable
            users={users}
            loading={loading}
            actionLoading={actionLoading}
            onStatusChange={handleStatusChange}
            onRoleChange={handleRoleChange}
          />
        )}

        {/* Pagination */}
        <footer className="ff-pagination">
          <p>
            Showing {firstRecord}–{lastRecord} of{" "}
            {pagination.totalUsers} users
          </p>

          <div className="ff-pagination-controls">
            <select
              aria-label="Users per page"
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value));
                setPage(1);
              }}
            >
              <option value={5}>5 / page</option>
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>

            <button
              aria-label="Previous page"
              className="ff-page-button"
              disabled={loading || page <= 1}
              onClick={() => setPage((prev) => prev - 1)}
            >
              <ChevronLeft size={18} />
            </button>

            <span className="ff-page-number">
              {page}
            </span>

            <button
              aria-label="Next page"
              className="ff-page-button"
              disabled={
                loading ||
                page >= pagination.totalPages
              }
              onClick={() => setPage((prev) => prev + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </footer>
      </section>

      <ConfirmDialog
        open={Boolean(confirmation)}
        title={confirmation?.title}
        description={confirmation?.description}
        confirmText={confirmation?.confirmText}
        danger={confirmation?.danger}
        loading={actionLoading}
        onConfirm={handleConfirm}
        onClose={() => setConfirmation(null)}
      />

    </main>
  );
}

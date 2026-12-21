
import {
  ShieldCheck,
  ShieldOff,
  UserCheck,
  ArrowUpCircle,
  Users,
} from "lucide-react";

const formatDate = (date) => {
  if (!date) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
};

export default function UserTable({
  users,
  loading,
  actionLoading,
  onStatusChange,
  onRoleChange,
}) {
  if (loading) {
    return (
      <div className="ff-table-loading">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="ff-skeleton ff-table-skeleton"
          />
        ))}
      </div>
    );
  }

  if (!users.length) {
    return (
      <div className="ff-empty-state">
        <Users size={44} />
        <h3>No users found</h3>
        <p>Try changing your search or filters.</p>
      </div>
    );
  }

  return (
    <div className="ff-table-wrapper">
      <table className="ff-user-table">
        <thead>
          <tr>
            <th>User</th>
            <th>Role</th>
            <th>Status</th>
            <th>Joined Date</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>
          {users.map((user) => (
            <tr key={user._id}>
              <td>
                <div className="ff-user-info">
                  <div className="ff-user-avatar">
                    {user.name?.charAt(0).toUpperCase()}
                  </div>

                  <div>
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                </div>
              </td>

              <td>
                <span
                  className={`ff-role-badge ${user.role.toLowerCase()}`}
                >
                  {user.role === "ADMIN" && (
                    <ShieldCheck size={13} />
                  )}
                  {user.role}
                </span>
              </td>

              <td>
                <span
                  className={`ff-status-badge ${user.status.toLowerCase()}`}
                >
                  <span className="ff-status-dot" />
                  {user.status}
                </span>
              </td>

              <td className="ff-date-cell">
                {formatDate(user.createdAt)}
              </td>

              <td>
                {user.role === "ADMIN" ? (
                  <span className="ff-protected-label">
                    <ShieldCheck size={15} />
                    Protected
                  </span>
                ) : (
                  <div className="ff-table-actions">
                    <button
                      type="button"
                      disabled={actionLoading}
                      className={
                        user.status === "ACTIVE"
                          ? "ff-action-button danger"
                          : "ff-action-button success"
                      }
                      title={
                        user.status === "ACTIVE"
                          ? "Block user"
                          : "Activate user"
                      }
                      aria-label={
                        user.status === "ACTIVE"
                          ? `Block ${user.name}`
                          : `Activate ${user.name}`
                      }
                      onClick={() => onStatusChange(user)}
                    >
                      {user.status === "ACTIVE" ? (
                        <ShieldOff size={17} />
                      ) : (
                        <UserCheck size={17} />
                      )}
                    </button>

                    {user.status === "ACTIVE" && (
                      <button
                        type="button"
                        className="ff-action-button primary"
                        disabled={actionLoading}
                        title="Promote to administrator"
                        aria-label={`Promote ${user.name}`}
                        onClick={() => onRoleChange(user)}
                      >
                        <ArrowUpCircle size={17} />
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

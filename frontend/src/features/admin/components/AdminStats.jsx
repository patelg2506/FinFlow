
import {
  Users,
  UserCheck,
  UserX,
  ShieldCheck,
} from "lucide-react";

const cards = [
  {
    label: "Total Users",
    key: "totalUsers",
    icon: Users,
    color: "blue",
    description: "Registered accounts",
  },
  {
    label: "Active Users",
    key: "activeUsers",
    icon: UserCheck,
    color: "green",
    description: "Active accounts",
  },
  {
    label: "Blocked Users",
    key: "blockedUsers",
    icon: UserX,
    color: "red",
    description: "Restricted accounts",
  },
  {
    label: "Administrators",
    key: "totalAdmins",
    icon: ShieldCheck,
    color: "purple",
    description: "Privileged accounts",
  },
];

export default function AdminStats({ stats, loading }) {
  return (
    <div className="ff-admin-stats">
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <article
            className="ff-stat-card"
            key={card.key}
          >
            <div className={`ff-stat-icon ${card.color}`}>
              <Icon size={23} />
            </div>

            <p className="ff-stat-label">
              {card.label}
            </p>

            {loading ? (
              <div className="ff-skeleton ff-stat-skeleton" />
            ) : (
              <h2>
                {stats?.[card.key] != null
                  ? stats[card.key].toLocaleString("en-IN")
                  : "—"}
              </h2>
            )}

            <span className="ff-stat-description">
              {card.description}
            </span>
          </article>
        );
      })}
    </div>
  );
}

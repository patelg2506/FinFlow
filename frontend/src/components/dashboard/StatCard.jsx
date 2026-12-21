import {
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react";

function StatCard({
  title,
  amount,
  change,
  positive,
  icon: Icon,
  color
}) {
  return (
    <article className="stat-card">
      <div className="stat-top">
        <span className="stat-title">{title}</span>

        <div
          className="stat-icon"
          style={{ "--icon-color": color }}
        >
          <Icon size={21} />
        </div>
      </div>

      <h2 className="stat-amount">{amount}</h2>

      <div className="stat-footer">
        <span className={positive ? "trend-up" : "trend-down"}>
          {positive
            ? <ArrowUpRight size={16} />
            : <ArrowDownRight size={16} />}
          {change}
        </span>

        <span>vs last month</span>
      </div>
    </article>
  );
}

export default StatCard;
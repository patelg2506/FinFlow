import AnalyticsPage from "../features/analytics/AnalyticsPage";
import BackendStatus from "../components/common/BackendStatus";

export default function Dashboard() {
  return (
    <div className="dashboard">
      <AnalyticsPage overview />
      <BackendStatus />
    </div>
  );
}
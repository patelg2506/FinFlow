import WalletPage from "../features/wallet/WalletPage";
import BackendStatus from "../components/common/BackendStatus";

export default function Dashboard() {
  return (
    <div className="dashboard">
      <WalletPage overview />
      <div style={{ marginTop: 24 }}>
        <BackendStatus />
      </div>
    </div>
  );
}

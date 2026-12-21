import {
  Wallet,
  TrendingUp,
  TrendingDown,
  CreditCard,
  ArrowUpRight
} from "lucide-react";

import StatCard from "../components/dashboard/StatCard";
import SpendingChart from "../components/dashboard/SpendingChart";
import TransactionTable from "../components/dashboard/TransactionTable";

import BackendStatus from "../components/common/BackendStatus";

function Dashboard() {
  return (
    <div className="dashboard">
      <section className="welcome-section">
        <div>
          <h1>Financial Overview</h1>
          <p>
            Track your money, manage your wallet
            and stay in control.
          </p>
        </div>

        <button className="primary-button" disabled>
          <ArrowUpRight size={18} />
          Transfer Money
        </button>
      </section>

      <section className="stats-grid">
        <StatCard
          title="Total Balance"
          amount="₹1,25,450"
          change="12.5%"
          positive={true}
          icon={Wallet}
          color="#2563eb"
        />

        <StatCard
          title="Total Income"
          amount="₹90,000"
          change="8.2%"
          positive={true}
          icon={TrendingUp}
          color="#059669"
        />

        <StatCard
          title="Total Expenses"
          amount="₹42,000"
          change="4.3%"
          positive={false}
          icon={TrendingDown}
          color="#d97706"
        />

        <StatCard
          title="Total Transactions"
          amount="128"
          change="6.8%"
          positive={true}
          icon={CreditCard}
          color="#7c3aed"
        />
      </section>

      <section className="dashboard-main-grid">
        <SpendingChart />

        <div className="wallet-card">
          <div className="wallet-card-top">
            <span>My Wallet</span>
            <Wallet size={22} />
          </div>

          <p>Available Balance</p>

          <h2>₹1,25,450.00</h2>

          <div className="wallet-number">
            <span>•••• •••• •••• 4589</span>
            <span>INR</span>
          </div>

          <div className="wallet-bottom">
            <span>FinFlow Digital Wallet</span>
            <span>DEMO ACCOUNT</span>
          </div>
        </div>
      </section>

      <TransactionTable />
      <BackendStatus />
    </div>
  );
}

export default Dashboard;
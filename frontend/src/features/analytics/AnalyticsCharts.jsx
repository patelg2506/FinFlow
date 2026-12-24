import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement,
  PointElement, ArcElement, Tooltip, Legend,
} from "chart.js";
import { Bar, Line, Doughnut } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend);

export const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const compactMoney = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
const sourceNames = { DEMO_TOPUP: "Wallet top-up", DEMO_SPEND: "Simulated spend", WALLET_TRANSFER: "Wallet transfer" };
export const sourceLabel = source => sourceNames[source] || source;
export const formatPaise = paise => money.format(paise / 100);

export function periodLabel(value, groupBy) {
  return new Date(value + "T00:00:00Z").toLocaleDateString("en-IN",
    groupBy === "month" ? { month: "short", year: "2-digit", timeZone: "UTC" } :
      { day: "numeric", month: "short", timeZone: "UTC" });
}

const blue = "#2563eb";
const orange = "#dc7835";
const green = "#168458";
const colors = ["#2563eb", "#dc7835", "#14a38b", "#7861c8", "#c44e7b", "#70829e"];

function cartesianOptions({ showLegend = true, beginAtZero = true } = {}) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: showLegend, position: "bottom", labels: { usePointStyle: true, boxWidth: 9, color: "#52657f", padding: 18 } },
      tooltip: { callbacks: { label: context => `${context.dataset.label}: ${money.format(context.parsed.y)}` } },
    },
    scales: {
      x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 10, maxRotation: 0, color: "#64748b" } },
      y: { beginAtZero, ticks: { callback: value => compactMoney.format(value), color: "#64748b", maxTicksLimit: 6 }, grid: { color: "#e8eef6" } },
    },
  };
}

export function FlowChart({ series, groupBy }) {
  const data = {
    labels: series.map(item => periodLabel(item.period, groupBy)),
    datasets: [
      { label: "Money in", data: series.map(item => item.creditPaise / 100), backgroundColor: blue, borderRadius: 5, maxBarThickness: 35 },
      { label: "Money out", data: series.map(item => item.debitPaise / 100), backgroundColor: orange, borderRadius: 5, maxBarThickness: 35 },
    ],
  };
  return <div className="ff-analytics-chart"><Bar data={data} options={cartesianOptions()} role="img" aria-label="Grouped bar chart of money in and money out by period"/></div>;
}

export function BalanceChart({ series, groupBy }) {
  const data = {
    labels: series.map(item => periodLabel(item.period, groupBy)),
    datasets: [{ label: "Period closing balance", data: series.map(item => item.closingBalancePaise / 100),
      borderColor: blue, backgroundColor: blue, pointRadius: series.length <= 31 ? 3 : 0, pointHoverRadius: 5,
      borderWidth: 2, tension: 0, fill: false }],
  };
  return <div className="ff-analytics-chart"><Line data={data} options={cartesianOptions({ showLegend: false })} role="img" aria-label="Line chart of closing wallet balance by period"/></div>;
}

export function OutflowChart({ bySource, total }) {
  const sources = bySource.filter(item => item.debitPaise > 0);
  if (total === 0) return <div className="ff-analytics-empty">No money out in this date range.</div>;
  const data = {
    labels: sources.map(item => sourceLabel(item.source)),
    datasets: [{ data: sources.map(item => item.debitPaise / 100),
      backgroundColor: sources.map((_, index) => colors[index % colors.length]), borderWidth: 2, borderColor: "#fff", hoverOffset: 5 }],
  };
  const options = {
    responsive: true, maintainAspectRatio: false, animation: false, cutout: "66%",
    plugins: { legend: { display: false },
      tooltip: { callbacks: { label: context => `${context.label}: ${money.format(context.parsed)}` } } },
  };
  return <>
    <div className="ff-analytics-donut">
      <Doughnut data={data} options={options} role="img" aria-label="Money out breakdown by transaction source"/>
      <div className="ff-analytics-donut-label" aria-hidden="true"><span>Money out</span><strong>{compactMoney.format(total / 100)}</strong></div>
    </div>
    <ul className="ff-analytics-legend">
      {sources.map((item, index) => <li key={item.source}>
        <span className="ff-analytics-dot" style={{ background: colors[index % colors.length] }}/>
        <span>{sourceLabel(item.source)}</span>
        <strong>{formatPaise(item.debitPaise)}</strong>
        <small>{(item.debitPaise / total * 100).toFixed(1)}%</small>
      </li>)}
    </ul>
  </>;
}

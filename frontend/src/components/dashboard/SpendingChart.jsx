import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend
} from "chart.js";

import { Bar } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend
);

const data = {
  labels: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],

  datasets: [
    {
      label: "Income",
      data: [65000, 72000, 68000, 80000, 75000, 90000],
      backgroundColor: "#2563eb",
      borderRadius: 6
    },
    {
      label: "Expenses",
      data: [30000, 35000, 32000, 38000, 29000, 42000],
      backgroundColor: "#dbeafe",
      borderRadius: 6
    }
  ]
};

const options = {
  responsive: true,
  maintainAspectRatio: false,

  plugins: {
    legend: {
      position: "bottom"
    }
  },

  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        callback: (value) => `₹${value / 1000}k`
      },
      grid: {
        color: "#f1f5f9"
      }
    },

    x: {
      grid: {
        display: false
      }
    }
  }
};

function SpendingChart() {
  return (
    <section className="chart-card">
      <div className="section-header">
        <div>
          <h3>Financial Overview</h3>
          <p>Income vs expenses</p>
        </div>

        <span className="chart-period">Last 6 months</span>
      </div>

      <div className="chart-container">
        <Bar data={data} options={options} />
      </div>
    </section>
  );
}

export default SpendingChart;
import Badge from "../common/Badge";

const transactions = [
  {
    id: "TRX-1001",
    name: "Amazon Shopping",
    category: "Shopping",
    date: "17 Dec 2026",
    amount: "-₹2,450",
    status: "Success",
    type: "debit"
  },
  {
    id: "TRX-1002",
    name: "Salary Credit",
    category: "Income",
    date: "15 Dec 2026",
    amount: "+₹75,000",
    status: "Success",
    type: "credit"
  },
  {
    id: "TRX-1003",
    name: "Electricity Bill",
    category: "Utilities",
    date: "13 Dec 2026",
    amount: "-₹1,800",
    status: "Pending",
    type: "debit"
  },
  {
    id: "TRX-1004",
    name: "Food & Dining",
    category: "Food",
    date: "12 Dec 2026",
    amount: "-₹850",
    status: "Failed",
    type: "debit"
  }
];

function TransactionTable() {
  return (
    <div className="transaction-card">
      <div className="section-header">
        <div>
          <h3>Recent Transactions</h3>
          <p>Your latest financial activities</p>
        </div>

        <button className="text-button" disabled>
          View all
        </button>
      </div>

      <div className="table-wrapper">
        <table className="transaction-table">
          <thead>
            <tr>
              <th>Transaction</th>
              <th>Date</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            {transactions.map((transaction) => (
              <tr key={transaction.id}>
                <td>
                  <div className="transaction-name">
                    <strong>{transaction.name}</strong>
                    <span>{transaction.id}</span>
                  </div>
                </td>

                <td>{transaction.date}</td>

                <td>
                  <strong
                    className={
                      transaction.type === "credit"
                        ? "amount-credit"
                        : "amount-debit"
                    }
                  >
                    {transaction.amount}
                  </strong>
                </td>

                <td>
                  <Badge
                    variant={
                      transaction.status === "Success"
                        ? "success"
                        : transaction.status === "Pending"
                        ? "warning"
                        : "danger"
                    }
                  >
                    {transaction.status}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default TransactionTable;
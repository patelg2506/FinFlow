// Quote CSV cells and neutralize spreadsheet formula prefixes in text columns.
function cell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function transactionsToCsv(transactions) {
  const header = ["Reference", "Direction", "Source", "Status", "Currency", "Amount",
    "Balance after", "Created at (UTC)"];
  const rows = transactions.map((entry) => [
    entry.reference, entry.direction, entry.source, entry.status, entry.currency,
    (entry.amountPaise / 100).toFixed(2), (entry.balanceAfterPaise / 100).toFixed(2), entry.createdAt,
  ]);
  return "\uFEFF" + [header, ...rows].map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

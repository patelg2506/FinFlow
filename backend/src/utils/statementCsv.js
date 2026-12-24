import { decimalMoney, dateTimeIST } from "./statementFormat.js";

export function csvCell(value) {
  let text = String(value ?? "");
  // Quote everything, escape delimiters/quotes and prevent common formula prefixes.
  if (/^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function statementToCsv(statement) {
  const { range, summary: s, currency, items } = statement;
  const rows = [
    ["Record type", "Date/time (IST)", "Reference", "Source", "Credit", "Debit", "Balance", "Currency"],
    ["OPENING", range.from, "", "", "", "", decimalMoney(s.openingBalancePaise), currency],
    ...items.map(item => ["TRANSACTION", dateTimeIST(item.createdAt), item.reference, item.source,
      item.direction === "CREDIT" ? decimalMoney(item.amountPaise) : "",
      item.direction === "DEBIT" ? decimalMoney(item.amountPaise) : "",
      decimalMoney(item.balanceAfterPaise), currency]),
    ["TOTAL", "", "", "", decimalMoney(s.creditPaise), decimalMoney(s.debitPaise), "", currency],
    ["CLOSING", range.to, "", "", "", "", decimalMoney(s.closingBalancePaise), currency],
  ];
  return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

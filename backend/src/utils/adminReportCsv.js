import { csvCell } from "./statementCsv.js";
import { decimalMoney, dateTimeIST } from "./statementFormat.js";

export function adminReportToCsv(items) {
  const rows=[["Date/time (IST)","Ledger reference","Wallet suffix (not unique)","Direction","Source","Amount","Currency"],
    ...items.map(t=>[dateTimeIST(t.createdAt),t.reference,t.walletSuffix,t.direction,t.source,decimalMoney(t.amountPaise),t.currency])];
  return "\uFEFF"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";
}

import { safeDbInteger } from "../utils/walletMoney.js";
import { DAY_MS } from "../validations/analytics.validation.js";
import { MAX_REPORT_PAGE } from "../validations/adminReport.validation.js";

export const MAX_REPORT_EXPORT_ROWS = 5000;
const add = (a, b) => {
  const sum = a + b;
  if (!Number.isSafeInteger(sum) || sum < 0) throw new Error("Unsafe report total");
  return sum;
};
const number = value => {
  if (value == null) throw new Error("Missing report total");
  return safeDbInteger(value);
};

export function reportPeriods({ from, to, groupBy }) {
  if (groupBy === "day") {
    const periods = [];
    for (let ms = Date.parse(from+"T00:00:00Z"); ms <= Date.parse(to+"T00:00:00Z"); ms += DAY_MS)
      periods.push(new Date(ms).toISOString().slice(0,10));
    return periods;
  }
  const periods = [];
  const date = new Date(from.slice(0,7)+"-01T00:00:00Z");
  while (date.toISOString().slice(0,10) <= to) {
    periods.push(date.toISOString().slice(0,10)); date.setUTCMonth(date.getUTCMonth()+1);
  }
  return periods;
}
function rangeDto({ from, to, days, groupBy, timezone }) { return { from,to,days,groupBy,timezone }; }
function metric() {
  return { creditPaise:0, debitPaise:0, creditCount:0, debitCount:0, ledgerEntryCount:0,
    transferCount:0, transferVolumePaise:0, newUsers:0 };
}
export function mongoReportPipeline(filters) {
  const format = filters.groupBy === "day" ? "%Y-%m-%d" : "%Y-%m-01";
  return [
    { $project: { _id:0, role:1, status:1, createdAt:1 } },
    { $facet: {
      current: [{ $group: { _id:null, totalUsers:{$sum:1},
        activeUsers:{$sum:{$cond:[{$eq:["$status","ACTIVE"]},1,0]}},
        blockedUsers:{$sum:{$cond:[{$eq:["$status","BLOCKED"]},1,0]}},
        totalAdmins:{$sum:{$cond:[{$eq:["$role","ADMIN"]},1,0]}},
        regularUsers:{$sum:{$cond:[{$eq:["$role","USER"]},1,0]}} } }],
      registrations: [
        {$match:{createdAt:{$gte:new Date(filters.fromEpoch*1000),$lt:new Date(filters.untilEpoch*1000)}}},
        {$group:{_id:{$dateToString:{format,date:"$createdAt",timezone:"Asia/Kolkata"}},count:{$sum:1}}},
        {$sort:{_id:1}},
      ],
    }},
  ];
}

export function combineAdminReport(filters, sql, mongo, generatedAt = new Date().toISOString()) {
  const map = new Map(reportPeriods(filters).map(period => [period,{period,...metric()}]));
  function bucket(period) {
    const b = map.get(period); if (!b) throw new Error("Unexpected report bucket"); return b;
  }
  for (const row of sql.ledgerRows) {
    const b=bucket(row.period); const amount=number(row.total_paise), count=number(row.tx_count);
    if (row.direction === "CREDIT") { b.creditPaise=add(b.creditPaise,amount); b.creditCount=add(b.creditCount,count); }
    else if (row.direction === "DEBIT") { b.debitPaise=add(b.debitPaise,amount); b.debitCount=add(b.debitCount,count); }
    else throw new Error("Unexpected ledger direction");
    b.ledgerEntryCount=add(b.ledgerEntryCount,count);
  }
  // Transfer receipts, NOT debit+credit ledger rows: count once per successful transfer.
  for (const row of sql.transferRows) {
    const b=bucket(row.period);
    b.transferCount=add(b.transferCount,number(row.transfer_count));
    b.transferVolumePaise=add(b.transferVolumePaise,number(row.total_paise));
  }
  for (const row of mongo.registrations ?? []) {
    const b=bucket(row._id); b.newUsers=add(b.newUsers,number(row.count));
  }
  const totals=metric(); const series=[...map.values()];
  for (const b of series) for (const field of Object.keys(totals)) totals[field]=add(totals[field],b[field]);
  const users=mongo.current?.[0] ?? {totalUsers:0,activeUsers:0,blockedUsers:0,totalAdmins:0,regularUsers:0};
  const current=Object.fromEntries(["totalUsers","activeUsers","blockedUsers","totalAdmins","regularUsers"].map(k=>[k,number(users[k])]));
  current.otherStatusUsers=current.totalUsers-add(current.activeUsers,current.blockedUsers);
  current.otherRoleUsers=current.totalUsers-add(current.totalAdmins,current.regularUsers);
  if (current.otherStatusUsers<0 || current.otherRoleUsers<0) throw new Error("Inconsistent user counts");
  return { range:rangeDto(filters),currency:"INR",generatedAt,
    current:{...current,walletCount:number(sql.wallet.wallet_count),totalWalletBalancePaise:number(sql.wallet.total_balance)},
    totals,series };
}

// No database modifications. Each MySQL operation uses a bounded consistent snapshot.
async function readSnapshot(pool, task) {
  const connection=await pool.getConnection(); let started=false, discard=false;
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    started=true;
    const result=await task(connection);
    await connection.commit(); return result;
  } catch(error) {
    if (started) { try { await connection.rollback(); } catch { discard=true; connection.destroy(); } }
    else { discard=true; connection.destroy(); }
    throw error;
  } finally { if (!discard) connection.release(); }
}
const ledgerFrom = " FROM wallet_transactions t INNER JOIN wallets w ON w.id = t.wallet_id";
export function transactionWhere(filters) {
  const conditions=["w.currency = ?", "t.created_at >= FROM_UNIXTIME(?)", "t.created_at < FROM_UNIXTIME(?)"];
  const values=["INR",filters.fromEpoch,filters.untilEpoch];
  if (filters.direction) { conditions.push("t.direction = ?"); values.push(filters.direction); }
  if (filters.source) { conditions.push("t.source = ?"); values.push(filters.source); }
  if (filters.reference) { conditions.push("t.reference LIKE ?"); values.push(filters.reference+"%"); }
  return { clause: " WHERE "+conditions.join(" AND "), values };
}
const rowSelect = "SELECT t.reference, t.direction, t.source, t.amount_paise, RIGHT(w.id, 8) AS wallet_suffix, UNIX_TIMESTAMP(t.created_at) AS created_epoch";
function dto(row) {
  return { reference:row.reference, direction:row.direction, source:row.source,
    amountPaise:number(row.amount_paise), currency:"INR", walletSuffix:row.wallet_suffix.toUpperCase(),
    createdAt:new Date(Math.round(Number(row.created_epoch)*1000)).toISOString() };
}
export function createAdminReportService(pool, aggregateUsers) {
  async function sqlOverview(filters) {
    return readSnapshot(pool, async connection => {
      const [[wallet]]=await connection.execute(
        "SELECT COUNT(*) AS wallet_count, COALESCE(SUM(balance_paise),0) AS total_balance FROM wallets WHERE currency = ?",["INR"]);
      const format=filters.groupBy==="day" ? "%Y-%m-%d" : "%Y-%m-01";
      const bucket=column=>`DATE_FORMAT(TIMESTAMPADD(SECOND,FLOOR(UNIX_TIMESTAMP(${column}))+19800,'1970-01-01 00:00:00'), '${format}')`;
      const [ledgerRows]=await connection.execute(
        `SELECT ${bucket("t.created_at")} AS period, t.direction, SUM(t.amount_paise) AS total_paise, COUNT(*) AS tx_count`+
        ledgerFrom+" WHERE w.currency = ? AND t.created_at >= FROM_UNIXTIME(?) AND t.created_at < FROM_UNIXTIME(?) GROUP BY period, t.direction ORDER BY period",
        ["INR",filters.fromEpoch,filters.untilEpoch]);
      const [transferRows]=await connection.execute(
        `SELECT ${bucket("created_at")} AS period, SUM(amount_paise) AS total_paise, COUNT(*) AS transfer_count FROM wallet_transfers
         WHERE created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?) GROUP BY period ORDER BY period`,
        [filters.fromEpoch,filters.untilEpoch]);
      return {wallet,ledgerRows,transferRows};
    });
  }
  async function overview(filters) {
    // Separate databases cannot share an atomic snapshot. Each read is independently consistent.
    const [sql, users] = await Promise.all([sqlOverview(filters),aggregateUsers(mongoReportPipeline(filters))]);
    return combineAdminReport(filters,sql,users[0]??{});
  }
  async function list(filters) {
    return readSnapshot(pool, async connection => {
      const {clause,values}=transactionWhere(filters);
      const [[count]]=await connection.execute("SELECT COUNT(*) AS total"+ledgerFrom+clause,values);
      const total=number(count.total);
      const [rows]=await connection.query(rowSelect+ledgerFrom+clause+" ORDER BY t.created_at DESC, t.id DESC LIMIT ? OFFSET ?",
        [...values,filters.limit,(filters.page-1)*filters.limit]);
      const totalPages=Math.max(1,Math.ceil(total/filters.limit));
      const lastPage=Math.min(MAX_REPORT_PAGE,totalPages);
      return {range:rangeDto(filters),items:rows.map(dto),pagination:{page:filters.page,limit:filters.limit,total,totalPages,lastPage,
        hasPreviousPage:filters.page>1,hasNextPage:filters.page<lastPage,capped:totalPages>MAX_REPORT_PAGE}};
    });
  }
  async function exportRows(filters) {
    return readSnapshot(pool, async connection => {
      const {clause,values}=transactionWhere(filters);
      const [rows]=await connection.query(rowSelect+ledgerFrom+clause+" ORDER BY t.created_at DESC, t.id DESC LIMIT ?",[...values,MAX_REPORT_EXPORT_ROWS+1]);
      if (rows.length>MAX_REPORT_EXPORT_ROWS) throw Object.assign(new Error("Report exceeds 5,000 records. Narrow your filters."),{statusCode:400});
      return rows.map(dto);
    });
  }
  return {overview,list,exportRows};
}

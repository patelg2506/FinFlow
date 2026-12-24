import test from "node:test";
import assert from "node:assert/strict";
import { parseAnalyticsFilters, istToday } from "../src/validations/analytics.validation.js";
import { aggregateAnalytics, createAnalyticsService } from "../src/services/analytics.service.js";

const NOW = Date.parse("2026-12-23T20:00:00Z"); // Dec 24, 01:30 IST
const USER = "aaaaaaaaaaaaaaaaaaaaaaaa";
const filters = parseAnalyticsFilters({ from:"2026-12-21", to:"2026-12-23", groupBy:"day" }, NOW);
const grouped = [
  { period:"2026-12-21", direction:"CREDIT", source:"DEMO_TOPUP", total_paise:"100000", tx_count:"1" },
  { period:"2026-12-21", direction:"DEBIT", source:"DEMO_SPEND", total_paise:"20000", tx_count:"2" },
  { period:"2026-12-23", direction:"DEBIT", source:"WALLET_TRANSFER", total_paise:"25050", tx_count:"1" },
  { period:"2026-12-23", direction:"CREDIT", source:"WALLET_TRANSFER", total_paise:"5000", tx_count:"1" },
];

test("IST calendar rollover and default last 30 days", () => {
  assert.equal(istToday(NOW), "2026-12-24");
  const f = parseAnalyticsFilters({}, NOW);
  assert.equal(f.from, "2026-11-25");
  assert.equal(f.to, "2026-12-24");
  assert.equal(f.days, 30);
  assert.equal(f.groupBy, "day");
});

test("inclusive start/end IST boundaries convert to a half-open epoch interval", () => {
  assert.equal(filters.fromEpoch, Date.parse("2026-12-20T18:30:00Z")/1000);
  assert.equal(filters.untilEpoch, Date.parse("2026-12-23T18:30:00Z")/1000);
  assert.equal(filters.days, 3);
});

test("valid leap date and 366-day range supported", () => {
  const f = parseAnalyticsFilters({from:"2024-01-01",to:"2024-12-31"}, NOW);
  assert.equal(f.days, 366);
  assert.equal(f.groupBy, "month");
});

test("invalid dates, missing boundaries, future dates and ranges >366 days rejected", () => {
  for (const query of [{from:"2026-12-01"}, {from:"2026-02-30",to:"2026-03-01"},
    {from:"2025-02-29",to:"2025-03-01"}, {from:"2026-12-23",to:"2026-12-21"},
    {from:"2026-12-21",to:"2026-12-25"}, {from:"2024-01-01",to:"2025-01-01"},
    {groupBy:"week"}, {from:["2026-12-01"],to:"2026-12-23"}, {userId:USER}]) {
    assert.throws(() => parseAnalyticsFilters(query, NOW), {statusCode:400});
  }
});

test("daily/monthly auto grouping and explicitly selected grouping", () => {
  assert.equal(parseAnalyticsFilters({from:"2026-10-22",to:"2026-12-23"},NOW).groupBy,"month");
  assert.equal(parseAnalyticsFilters({from:"2026-12-21",to:"2026-12-23",groupBy:"month"},NOW).groupBy,"month");
  assert.equal(parseAnalyticsFilters({from:"2026-01-01",to:"2026-12-23",groupBy:"day"},NOW).groupBy,"day");
});

test("groups ledger amounts and counts, preserves opening balance, computes net and closing", () => {
  const data = aggregateAnalytics(filters, grouped, 10000);
  assert.deepEqual(data.summary, { creditPaise:105000, debitPaise:45050, creditCount:2,
    debitCount:3, transactionCount:5, netPaise:59950, openingBalancePaise:10000, closingBalancePaise:69950 });
  assert.equal(data.series[0].closingBalancePaise, 90000);
  assert.equal(data.series[2].closingBalancePaise, 69950);
});

test("missing dates are zero-filled and closing balance carries forward", () => {
  const {series} = aggregateAnalytics(filters, grouped, 10000);
  assert.deepEqual(series.map(x=>x.period),["2026-12-21","2026-12-22","2026-12-23"]);
  assert.equal(series[1].creditPaise,0);
  assert.equal(series[1].debitPaise,0);
  assert.equal(series[1].closingBalancePaise,90000);
  assert.equal(series[1].transactionCount,0);
});

test("source breakdown separates credits and debits even for wallet transfers", () => {
  const {bySource} = aggregateAnalytics(filters, grouped, 10000);
  assert.equal(bySource.length,3);
  const transfer = bySource.find(x=>x.source==="WALLET_TRANSFER");
  assert.deepEqual(transfer,{source:"WALLET_TRANSFER",creditPaise:5000,debitPaise:25050,creditCount:1,debitCount:1,transactionCount:2});
});

test("monthly buckets cross year boundaries and include partial months", () => {
  const f = parseAnalyticsFilters({from:"2025-11-20",to:"2026-02-01",groupBy:"month"},NOW);
  const rows = [{period:"2025-12-01",direction:"CREDIT",source:"DEMO_TOPUP",total_paise:"50000",tx_count:"1"}];
  const {series} = aggregateAnalytics(f, rows, 500);
  assert.deepEqual(series.map(x=>x.period),["2025-11-01","2025-12-01","2026-01-01","2026-02-01"]);
  assert.deepEqual(series.map(x=>x.closingBalancePaise),[500,50500,50500,50500]);
});

test("empty period preserves opening/closing balance with zero movement", () => {
  const {summary,series,bySource}=aggregateAnalytics(filters,[],95000);
  assert.equal(summary.transactionCount,0);
  assert.equal(summary.netPaise,0);
  assert.equal(summary.closingBalancePaise,95000);
  assert.ok(series.every(item=>item.closingBalancePaise===95000));
  assert.deepEqual(bySource,[]);
});

test("negative net is valid when wallet has enough opening balance", () => {
  const result=aggregateAnalytics(filters,[{period:"2026-12-21",direction:"DEBIT",source:"DEMO_SPEND",total_paise:1000,tx_count:1}],2000);
  assert.equal(result.summary.netPaise,-1000);
  assert.equal(result.summary.closingBalancePaise,1000);
});

test("unsafe totals, unknown periods, invalid directions and inconsistent negative balances reject", () => {
  const base={period:"2026-12-21",direction:"CREDIT",source:"DEMO_TOPUP",total_paise:1,tx_count:1};
  assert.throws(()=>aggregateAnalytics(filters,[{...base,total_paise:"9007199254740992"}],0));
  assert.throws(()=>aggregateAnalytics(filters,[{...base,total_paise:Number.MAX_SAFE_INTEGER},base],0));
  assert.throws(()=>aggregateAnalytics(filters,[{...base,period:"2026-12-25"}],0));
  assert.throws(()=>aggregateAnalytics(filters,[{...base,direction:"OTHER"}],0));
  assert.throws(()=>aggregateAnalytics(filters,[{...base,direction:"DEBIT"}],0));
});

function fakePool({ missingWallet=false, failAt="", rollbackFails=false }={}) {
  const calls=[];
  const conn={
    async query(sql) {
      calls.push({sql});
      if(failAt==="setup") throw new Error("failed setup");
      return [[]];
    },
    async execute(sql,params) {
      calls.push({sql,params});
      if(sql.includes("FROM wallets")) return [missingWallet?[]:[{id:"wallet-id",currency:"INR",balance_paise:"100000"}]];
      if(sql.startsWith("SELECT balance_after_paise")) return [[{balance_after_paise:"10000"}]];
      if(sql.includes("SUM(amount_paise)")) {
        if(failAt==="aggregate") throw new Error("failed aggregation");
        return [grouped];
      }
      if(sql.includes("LIMIT 5")) {
        if(failAt==="recent") throw new Error("failed recent");
        return [[{reference:"ref-1",direction:"DEBIT",source:"WALLET_TRANSFER",amount_paise:"25050",balance_after_paise:"64950",created_epoch:"1797900300.123"}]];
      }
      throw new Error("Unexpected SQL");
    },
    async commit(){calls.push("commit");},
    async rollback(){calls.push("rollback"); if(rollbackFails) throw new Error("rollback failed");},
    release(){calls.push("release");},
    destroy(){calls.push("destroy");},
  };
  return { calls, pool:{ async getConnection(){return conn;} } };
}

test("service uses a repeatable-read read-only snapshot and owner-scoped parameterized queries", async () => {
  const {pool,calls}=fakePool();
  const data=await createAnalyticsService(pool).overview(USER,filters);
  assert.match(calls[0].sql,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/);
  assert.match(calls[1].sql,/WITH CONSISTENT SNAPSHOT, READ ONLY/);
  assert.deepEqual(calls[2].params,[USER]);
  assert.match(calls[2].sql,/WHERE user_id = \?/);
  assert.deepEqual(calls[3].params,["wallet-id",filters.fromEpoch]);
  assert.match(calls[3].sql,/created_at < FROM_UNIXTIME\(\?\)/);
  assert.deepEqual(calls[4].params,["wallet-id",filters.fromEpoch,filters.untilEpoch]);
  assert.match(calls[4].sql,/GROUP BY period, direction, source/);
  assert.match(calls[4].sql,/UNIX_TIMESTAMP\(created_at\)/);
  assert.match(calls[4].sql,/%Y-%m-%d/);
  assert.deepEqual(calls[5].params,["wallet-id",filters.fromEpoch,filters.untilEpoch]);
  assert.match(calls[5].sql,/LIMIT 5/);
  assert.deepEqual(calls.slice(-2),["commit","release"]);
  assert.equal(data.currentBalancePaise,100000);
  assert.equal(data.summary.closingBalancePaise,69950);
  assert.equal(data.recentTransactions[0].amountPaise,25050);
});

test("user without wallet sees zero data without creating a wallet or scanning ledger", async () => {
  const {pool,calls}=fakePool({missingWallet:true});
  const data=await createAnalyticsService(pool).overview(USER,filters);
  assert.equal(data.currentBalancePaise,0);
  assert.equal(data.summary.transactionCount,0);
  assert.equal(data.series.length,3);
  assert.deepEqual(data.bySource,[]);
  assert.deepEqual(data.recentTransactions,[]);
  assert.equal(calls.filter(x=>x?.sql?.includes("wallet_transactions")).length,0);
  assert.deepEqual(calls.slice(-2),["commit","release"]);
});

test("aggregation failure rolls back and releases connection", async () => {
  const {pool,calls}=fakePool({failAt:"aggregate"});
  await assert.rejects(createAnalyticsService(pool).overview(USER,filters),/failed aggregation/);
  assert.deepEqual(calls.slice(-2),["rollback","release"]);
});

test("failed rollback discards the connection", async () => {
  const {pool,calls}=fakePool({failAt:"recent",rollbackFails:true});
  await assert.rejects(createAnalyticsService(pool).overview(USER,filters),/failed recent/);
  assert.deepEqual(calls.slice(-2),["rollback","destroy"]);
});

test("failed transaction setup discards connection", async () => {
  const {pool,calls}=fakePool({failAt:"setup"});
  await assert.rejects(createAnalyticsService(pool).overview(USER,filters),/failed setup/);
  assert.equal(calls.at(-1),"destroy");
});

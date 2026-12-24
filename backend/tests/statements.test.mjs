import test from "node:test";
import assert from "node:assert/strict";
import { parseStatementFilters } from "../src/validations/statement.validation.js";
import { buildStatement, paginateStatement, createStatementService, MAX_STATEMENT_ROWS } from "../src/services/statement.service.js";
import { statementToCsv, csvCell } from "../src/utils/statementCsv.js";
import { dateTimeIST, decimalMoney, groupedMoney, statementFilename } from "../src/utils/statementFormat.js";
import { EventEmitter } from "node:events";
import { planStatementPages, renderStatementPdf } from "../src/utils/statementPdf.js";

const A = "aaaaaaaaaaaaaaaaaaaaaaaa", B = "bbbbbbbbbbbbbbbbbbbbbbbb";
const wallet = { id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", currency: "INR" };
const now = Date.parse("2026-12-24T10:00:00Z");
const filters = parseStatementFilters({ from: "2026-12-01", to: "2026-12-23" }, { now });
const row = (i, direction, amount, balance, created = filters.fromEpoch + i) => ({
  reference: `00000000-1111-4111-8111-${String(i).padStart(12,"0")}`,
  source: direction === "CREDIT" ? "DEMO_TOPUP" : "WALLET_TRANSFER",
  direction, amount_paise: String(amount), balance_after_paise: String(balance), created_epoch: String(created),
});
const rows = [row(1,"CREDIT",250050,1250050), row(2,"DEBIT",100000,1150050)];
const build = overrides => buildStatement({
  wallet, openingBalancePaise: 1000000, rows, filters, generatedAt: "2026-12-24T10:00:00.000Z", ...overrides,
});

test("default current month based on IST, not UTC calendar", () => {
  const result = parseStatementFilters({}, { now: Date.parse("2026-11-30T18:30:01Z") });
  assert.equal(result.from, "2026-12-01");
  assert.equal(result.to, "2026-12-01");
  assert.equal(result.page, 1); assert.equal(result.limit, 25);
});
test("inclusive dates convert to exclusive end epoch in IST", () => {
  const result = parseStatementFilters({ from: "2026-12-01", to: "2026-12-01" }, { now });
  assert.equal(result.fromEpoch, Date.parse("2026-11-30T18:30:00Z") / 1000);
  assert.equal(result.untilEpoch, Date.parse("2026-12-01T18:30:00Z") / 1000);
  assert.equal(result.timezone, "Asia/Kolkata");
});
test("reject future dates, invalid date, too long or reversed range, extra filters and arrays", () => {
  for (const query of [{ from: "2026-12-01" }, { from: "2026-02-30", to: "2026-03-01" },
    { from: "2026-12-23", to: "2026-12-01" }, { from: "2026-12-01", to: "2026-12-25" },
    { from: "2025-01-01", to: "2026-12-23" }, { userId: B }, { direction: "CREDIT" },
    { page: "0" }, { limit: "101" }, { page: ["2"] }]) {
    assert.throws(() => parseStatementFilters(query, { now }), { statusCode: 400 });
  }
  assert.throws(() => parseStatementFilters({ page: "2" }, { now, exportMode: true }), { statusCode: 400 });
  assert.equal(parseStatementFilters({}, { now, exportMode: true }).page, undefined);
});
test("valid leap date and pagination", () => {
  const f = parseStatementFilters({ from:"2024-02-29", to:"2024-03-01",page:"2",limit:"100" },{ now });
  assert.equal(f.days,2); assert.equal(f.page,2); assert.equal(f.limit,100);
});
test("statement computes exact opening, credit/debit totals, closing and recorded balances", () => {
  const s = build();
  assert.deepEqual(s.summary, { openingBalancePaise:1000000,creditPaise:250050,debitPaise:100000,closingBalancePaise:1150050,transactionCount:2 });
  assert.equal(s.items[1].balanceAfterPaise, 1150050);
  assert.equal(s.walletLabel,"Wallet ending AAAAAAAA");
  assert.ok(!JSON.stringify(s).includes("user_id")); assert.equal(s.range.from,"2026-12-01");
});
test("no activity keeps historical opening balance as closing balance", () => {
  const s = build({ rows:[] });
  assert.equal(s.summary.closingBalancePaise,1000000);
  assert.equal(s.summary.creditPaise,0); assert.equal(s.summary.transactionCount,0);
});
test("new user with no wallet gets zero statement", () => {
  const s = build({ wallet:undefined,openingBalancePaise:0,rows:[] });
  assert.equal(s.summary.closingBalancePaise,0); assert.equal(s.walletLabel,"No wallet created");
});
test("reject inconsistent ledger running balance, wrong direction and boundary rows", () => {
  assert.throws(() => build({ rows:[row(1,"CREDIT",250050,1)] }), { statusCode:409 });
  assert.throws(() => build({ rows:[row(1,"OTHER",250050,1250050)] }), { statusCode:409 });
  assert.throws(() => build({ rows:[row(1,"CREDIT",250050,1250050,filters.untilEpoch)] }), { statusCode:409 });
  assert.throws(() => build({ rows:[row(1,"CREDIT",0,1000000)] }), { statusCode:409 });
});
test("range with more than 5,000 ledger rows fails instead of silently truncating", () => {
  assert.throws(() => build({ rows:Array(MAX_STATEMENT_ROWS+1).fill(rows[0]) }), { statusCode:400 });
});
test("pagination leaves full statement totals unchanged", () => {
  const s = build(), preview = paginateStatement(s,{page:2,limit:1});
  assert.equal(preview.items.length,1); assert.equal(preview.items[0].reference,rows[1].reference);
  assert.deepEqual(preview.summary,s.summary);
  assert.deepEqual(preview.pagination,{page:2,limit:1,total:2,totalPages:2,hasPreviousPage:true,hasNextPage:false});
});

function fakePool({ noWallet=false, failAt="", failRollback=false }={}) {
  const calls=[];
  return { calls, pool:{ async getConnection() {
    return { async query(sql, params) {
      calls.push({sql,params});
      if (sql.startsWith("SET") && failAt==="setup") throw new Error("setup failed");
      if (!params) return [];
      assert.match(sql,/wallet_id = \? AND created_at >= FROM_UNIXTIME\(\?\) AND created_at < FROM_UNIXTIME\(\?\)/);
      assert.match(sql,/ORDER BY created_at ASC, id ASC LIMIT \?/);
      assert.deepEqual(params,[wallet.id,filters.fromEpoch,filters.untilEpoch,5001]);
      if (failAt==="ledger") throw new Error("ledger failed");
      return [rows];
    }, async execute(sql,params) {
      calls.push({sql,params});
      if (sql.includes("FROM wallets")) { assert.match(sql,/user_id = \?/); assert.deepEqual(params,[A]); return [noWallet ? [] : [wallet]]; }
      assert.match(sql,/wallet_id = \? AND created_at < FROM_UNIXTIME\(\?\)/);
      assert.match(sql,/ORDER BY created_at DESC, id DESC LIMIT 1/);
      assert.deepEqual(params,[wallet.id,filters.fromEpoch]); return [[{balance_after_paise:"1000000"}]];
    }, async commit(){calls.push("commit");},async rollback(){calls.push("rollback");if(failRollback)throw new Error("rollback failed");},
    release(){calls.push("release");},destroy(){calls.push("destroy");} };
  } } };
}

test("service uses read-only snapshot, owner's wallet, exclusive date boundary and releases", async () => {
  const {pool,calls}=fakePool();
  const data=await createStatementService(pool).preview(A,filters);
  assert.match(calls[0].sql,/REPEATABLE READ/); assert.match(calls[1].sql,/CONSISTENT SNAPSHOT, READ ONLY/);
  assert.equal(data.summary.closingBalancePaise,1150050); assert.deepEqual(calls.slice(-2),["commit","release"]);
});
test("service does not insert wallet or query ledger when wallet missing", async () => {
  const {pool,calls}=fakePool({noWallet:true});
  assert.equal((await createStatementService(pool).read(A,filters)).summary.transactionCount,0);
  assert.equal(calls.length,5);
  assert.ok(!calls.some(c=>c.sql?.includes("wallet_transactions")));
});
test("rollback and release after query failure", async () => {
  const {pool,calls}=fakePool({failAt:"ledger"});
  await assert.rejects(createStatementService(pool).read(A,filters),/ledger failed/);
  assert.deepEqual(calls.slice(-2),["rollback","release"]);
});
test("destroy connection if setup or rollback fails", async () => {
  for (const options of [{failAt:"setup"}, {failAt:"ledger",failRollback:true}]) {
    const {pool,calls}=fakePool(options);
    await assert.rejects(createStatementService(pool).read(A,filters));
    assert.equal(calls.at(-1),"destroy"); assert.ok(!calls.includes("release"));
  }
});
test("CSV has BOM, opening and closing records, exact numbers and totals", () => {
  const csv = statementToCsv(build());
  assert.equal(csv[0],"\uFEFF");
  assert.match(csv,/"OPENING","2026-12-01","","","","","10000.00","INR"/);
  assert.match(csv,/"TOTAL","","","","2500.50","1000.00","","INR"/);
  assert.match(csv,/"CLOSING","2026-12-23","","","","","11500.50","INR"/);
  assert.equal(csv.split("\r\n").filter(line=>line.startsWith('"TRANSACTION"')).length,2);
});
test("CSV quoting and formula injection defense", () => {
  for(const value of ["=1+1","+cmd"," -2","\t=1","@SUM(A1)","＝1"]) assert.ok(csvCell(value).startsWith("\"'"));
  assert.equal(csvCell('a,b"c'),'"a,b""c"');
  assert.equal(csvCell("250.50"),'"250.50"');
});
test("exact paise formatting, IST timestamp, date-stamped filename", () => {
  assert.equal(decimalMoney(9007199254740991),"90071992547409.91");
  assert.equal(groupedMoney(123456789),"12,34,567.89");
  assert.equal(dateTimeIST("2026-11-30T18:30:00.123Z"),"2026-12-01 00:00:00.123");
  assert.equal(statementFilename(filters,"csv"),"FinFlow-statement-2026-12-01-to-2026-12-23.csv");
});
test("PDF pagination preserves all rows and includes empty page", () => {
  const all = Array.from({length:5000},(_,i)=>i);
  const pages = planStatementPages(all);
  assert.deepEqual(pages.flat(),all); assert.ok(pages.length>100);
  assert.deepEqual(planStatementPages([]),[[]]); assert.ok(pages.every(page=>page.length<=26));
});

// Layout contract test with an injected PDF document; checks exact page and text positions.
class FakeDoc extends EventEmitter {
  static last;
  constructor(){super();FakeDoc.last=this;this.pages=[];this.fontValue=9;}
  addPage(){this.pages.push([]);return this;}
  font(){return this;}fontSize(value){this.fontValue=value;return this;}fillColor(){return this;}
  widthOfString(value){return value.length * this.fontValue * .59;}
  text(value,x,y){assert.ok(x>=38 && x+this.widthOfString(value)<=558);assert.ok(y>=36 && y+this.fontValue<804);this.pages.at(-1).push(value);return this;}
  roundedRect(){return this;}rect(){return this;}fill(){return this;}moveTo(){return this;}lineTo(){return this;}lineWidth(){return this;}strokeColor(){return this;}stroke(){return this;}
  end(){this.emit("data",Buffer.from("FAKE"));this.emit("end");} destroy(){}
}
test("PDF layout repeats headings, page numbers and every transaction reference", async () => {
  const r=Array.from({length:70},(_,i)=>row(i+1,"CREDIT",100,1000000+100*(i+1)));
  const s=build({rows:r});
  const result=await renderStatementPdf(FakeDoc,s);
  assert.equal(result.toString(),"FAKE");
  const pages=FakeDoc.last.pages;
  assert.equal(pages.length,planStatementPages(s.items).length);
  for(const ref of s.items.map(x=>x.reference)) assert.equal(pages.flat().filter(text=>text===ref).length,1);
  pages.forEach((p,i)=>{assert.ok(p.includes("Date / time (IST)"));assert.ok(p.includes(`Page ${i+1} / ${pages.length}`));});
});
test("empty statement PDF uses one page and clear empty message", async () => {
  await renderStatementPdf(FakeDoc,build({rows:[]}));
  assert.equal(FakeDoc.last.pages.length,1);
  assert.ok(FakeDoc.last.pages[0].includes("No committed transactions in this date range."));
});

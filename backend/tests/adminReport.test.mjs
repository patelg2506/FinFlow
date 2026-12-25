import test from "node:test";
import assert from "node:assert/strict";
import { parseAdminReportFilters } from "../src/validations/adminReport.validation.js";
import { reportPeriods,mongoReportPipeline,combineAdminReport,transactionWhere,createAdminReportService } from "../src/services/adminReport.service.js";
import { adminReportToCsv } from "../src/utils/adminReportCsv.js";
import { authorize } from "../src/middleware/authorize.middleware.js";

const now=Date.parse("2026-12-24T10:00:00Z");
const range={from:"2026-12-01",to:"2026-12-03"};
const filters=parseAdminReportFilters({...range,groupBy:"day"},{now});
const listFilters=parseAdminReportFilters({...range,page:"1",limit:"25",direction:"CREDIT",source:"DEMO_TOPUP",reference:"ABCD"},{now,mode:"list"});
const sql={wallet:{wallet_count:2,total_balance:"1234500"},ledgerRows:[
 {period:"2026-12-01",direction:"CREDIT",total_paise:"20000",tx_count:2},
 {period:"2026-12-01",direction:"DEBIT",total_paise:"10000",tx_count:1},
 {period:"2026-12-03",direction:"CREDIT",total_paise:"1000",tx_count:1},
],transferRows:[{period:"2026-12-01",total_paise:"10000",transfer_count:1}]};
const mongo={current:[{totalUsers:3,activeUsers:2,blockedUsers:1,totalAdmins:1,regularUsers:2}],registrations:[{_id:"2026-12-03",count:1}]};
const row={reference:"abcd0000-1111-4111-8111-000000000001",direction:"CREDIT",source:"DEMO_TOPUP",amount_paise:"10000",wallet_suffix:"abcd1234",created_epoch:filters.fromEpoch+1};

test("overview date default and group validation",()=>{
 const f=parseAdminReportFilters({}, {now});assert.equal(f.days,30);assert.equal(f.groupBy,"day");assert.equal(f.to,"2026-12-24");
 assert.throws(()=>parseAdminReportFilters({groupBy:"week"},{now}),{statusCode:400});
});
test("date boundaries and validation reuse IST validator",()=>{
 assert.equal(filters.fromEpoch,Date.parse("2026-11-30T18:30:00Z")/1000);
 assert.equal(filters.untilEpoch,Date.parse("2026-12-03T18:30:00Z")/1000);
 for(const q of [{from:"2026-12-01"},{from:"2026-02-30",to:"2026-03-01"},{from:"2026-12-03",to:"2026-12-01"},{from:"2026-12-01",to:"2026-12-30"},{from:"2020-12-01",to:"2026-12-03"}])assert.throws(()=>parseAdminReportFilters(q,{now}),{statusCode:400});
});
test("list rejects unsupported query keys and unsafe filters",()=>{
 for(const q of [{userId:"abc"},{page:"1001"},{limit:"101"},{direction:"credit"},{source:"NOT_VALID"},{reference:"%' OR 1=1"},{reference:["abc"]}])assert.throws(()=>parseAdminReportFilters(q,{now,mode:"list"}),{statusCode:400});
 assert.throws(()=>parseAdminReportFilters({page:"2"},{now,mode:"export"}),{statusCode:400});
 assert.equal(listFilters.reference,"abcd");
});
test("build parameterized clause and normalized reference prefix",()=>{
 const {clause,values}=transactionWhere(listFilters);
 assert.match(clause,/t\.direction = \?/);assert.match(clause,/t\.source = \?/);assert.match(clause,/t\.reference LIKE \?/);
 assert.deepEqual(values,["INR",filters.fromEpoch,filters.untilEpoch,"CREDIT","DEMO_TOPUP","abcd%"]);
 assert.ok(!clause.includes("abcd"));
});
test("day and monthly periods fill gaps and handle partial months",()=>{
 assert.deepEqual(reportPeriods(filters),["2026-12-01","2026-12-02","2026-12-03"]);
 const months=parseAdminReportFilters({from:"2026-10-20",to:"2026-12-03",groupBy:"month"},{now});
 assert.deepEqual(reportPeriods(months),["2026-10-01","2026-11-01","2026-12-01"]);
});
test("aggregate gross ledger activity, user registrations and transfer receipts only once",()=>{
 const r=combineAdminReport(filters,sql,mongo);
 assert.equal(r.current.totalUsers,3);assert.equal(r.current.totalWalletBalancePaise,1234500);
 assert.equal(r.totals.creditPaise,21000);assert.equal(r.totals.debitPaise,10000);
 assert.equal(r.totals.ledgerEntryCount,4);assert.equal(r.totals.transferCount,1);assert.equal(r.totals.transferVolumePaise,10000);
 assert.equal(r.totals.newUsers,1);assert.equal(r.series[1].ledgerEntryCount,0);assert.equal(r.series[1].newUsers,0);
});
test("empty database produces zero totals, and unknown status is separately counted",()=>{
 const r=combineAdminReport(filters,{wallet:{wallet_count:0,total_balance:"0"},ledgerRows:[],transferRows:[]},{});
 assert.equal(r.current.walletCount,0);assert.equal(r.current.totalUsers,0);assert.equal(r.totals.transferVolumePaise,0);
 const x=combineAdminReport(filters,sql,{...mongo,current:[{...mongo.current[0],totalUsers:4}]});
 assert.equal(x.current.otherStatusUsers,1);assert.equal(x.current.otherRoleUsers,1);
});
test("reject unsafe integer and invalid buckets",()=>{
 assert.throws(()=>combineAdminReport(filters,{...sql,wallet:{wallet_count:2,total_balance:"9007199254740992"}},mongo));
 assert.throws(()=>combineAdminReport(filters,{...sql,ledgerRows:[{period:"2026-12-04",direction:"CREDIT",total_paise:1,tx_count:1}]},mongo));
});
test("Mongo projection excludes credentials and uses IST date range and grouping",()=>{
 const pipeline=mongoReportPipeline(filters);
 assert.deepEqual(pipeline[0],{$project:{_id:0,role:1,status:1,createdAt:1}});
 const stages=pipeline[1].$facet.registrations;
 assert.equal(stages[0].$match.createdAt.$gte.getTime(),filters.fromEpoch*1000);
 assert.equal(stages[0].$match.createdAt.$lt.getTime(),filters.untilEpoch*1000);
 assert.equal(stages[1].$group._id.$dateToString.timezone,"Asia/Kolkata");
 assert.equal(stages[1].$group._id.$dateToString.format,"%Y-%m-%d");
});

function fakePool({fail="",overflow=false,rollbackFail=false,total=1}={}) {
 const calls=[];
 const pool={async getConnection(){return {
  async query(q,p){calls.push({q,p});if(q.startsWith("SET")&&fail==="setup")throw Error("setup");if(!p)return [];
   if(fail==="list")throw Error("query failed");
   assert.match(q,/ORDER BY t.created_at DESC, t.id DESC LIMIT \?/);
   return [overflow?Array(5001).fill(row):[row]];
  },
  async execute(q,p){calls.push({q,p});
   if(q.includes("SUM(balance_paise)"))return [[sql.wallet]];
   if(q.includes("SUM(t.amount_paise)"))return [sql.ledgerRows];
   if(q.includes("FROM wallet_transfers"))return [sql.transferRows];
   if(q.includes("COUNT(*) AS total"))return [[{total}]];
   throw Error("unexpected SQL");
  },
  async commit(){calls.push("commit");},async rollback(){calls.push("rollback");if(rollbackFail)throw Error("rollback failed");},
  release(){calls.push("release");},destroy(){calls.push("destroy");}
 };}};
 return {pool,calls};
}
test("overview reads SQL consistent snapshot and receipt query, invokes single Mongo pipeline",async()=>{
 const {pool,calls}=fakePool();
 const s=createAdminReportService(pool,async pipeline=>{assert.deepEqual(pipeline,mongoReportPipeline(filters));return [mongo];});
 const r=await s.overview(filters);
 assert.equal(r.totals.transferCount,1);
 assert.match(calls[0].q,/REPEATABLE READ/);assert.match(calls[1].q,/CONSISTENT SNAPSHOT, READ ONLY/);
 assert.ok(calls.some(c=>c.q?.includes("FROM wallet_transfers")));
 assert.deepEqual(calls.slice(-2),["commit","release"]);
});
test("list filters identical for COUNT and data; DTO omits owner IDs and running balance",async()=>{
 const {pool,calls}=fakePool();
 const r=await createAdminReportService(pool,()=>[]).list(listFilters);
 assert.equal(r.pagination.total,1);assert.equal(r.items[0].walletSuffix,"ABCD1234");
 assert.equal(r.items[0].amountPaise,10000);
 assert.ok(!("user_id" in r.items[0]));assert.ok(!("balanceAfterPaise" in r.items[0]));
 assert.deepEqual(calls[3].p.slice(0,-2),calls[2].p);
 assert.deepEqual(calls[3].p.slice(-2),[25,0]);
});
test("page cap is explicit",async()=>{
 const {pool}=fakePool({total:100000});
 const r=await createAdminReportService(pool,()=>[]).list({...listFilters,page:1000});
 assert.equal(r.pagination.lastPage,1000);assert.equal(r.pagination.capped,true);assert.equal(r.pagination.hasNextPage,false);
});
test("CSV export reads full filtered report, uses limit plus one and fails on overflow",async()=>{
 const {pool,calls}=fakePool();
 const service=createAdminReportService(pool,()=>[]);
 const rows=await service.exportRows(listFilters);
 assert.equal(rows.length,1);assert.equal(calls[2].p.at(-1),5001);
 const over=fakePool({overflow:true});
 await assert.rejects(createAdminReportService(over.pool,()=>[]).exportRows(listFilters),{statusCode:400});
 assert.deepEqual(over.calls.slice(-2),["rollback","release"]);
});
test("rollback/release or destroy after failures",async()=>{
 for(const options of [{fail:"list"},{fail:"list",rollbackFail:true},{fail:"setup"}]){
  const {pool,calls}=fakePool(options);
  await assert.rejects(createAdminReportService(pool,()=>[]).list(listFilters));
  assert.equal(calls.at(-1),options.rollbackFail||options.fail==="setup"?"destroy":"release");
 }
});
test("CSV exact decimals and escaping, no PII columns",()=>{
 const csv=adminReportToCsv([{reference:"=1+1",walletSuffix:"ABCD1234",direction:"CREDIT",source:"DEMO_TOPUP",amountPaise:12345,currency:"INR",createdAt:"2026-11-30T18:30:00.000Z"}]);
 assert.equal(csv[0],"\uFEFF");assert.match(csv,/"2026-12-01 00:00:00.000"/);assert.match(csv,/"123.45"/);
 assert.ok(csv.includes("\"'=1+1\""));assert.ok(!csv.includes("Email"));
});
test("existing RBAC middleware admits ADMIN only",()=>{
 function invoke(user){
  let status=200,called=false;
  const res={status(code){status=code;return this;},json(){}};
  authorize("ADMIN")({user},res,()=>{called=true;});
  return {status,called};
 }
 assert.deepEqual(invoke(undefined),{status:401,called:false});
 assert.deepEqual(invoke({role:"USER"}),{status:403,called:false});
 assert.deepEqual(invoke({role:"ADMIN"}),{status:200,called:true});
});

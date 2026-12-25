import test from "node:test";
import assert from "node:assert/strict";
import { presetRange,validateReportRange,reportListParams,validReference,adminMoney,count,sourceName } from "../src/features/adminReports/reportCore.js";
const range={from:"2026-12-01",to:"2026-12-23",groupBy:"day"};
test("IST preset and valid range",()=>{
 assert.equal(presetRange(7,Date.parse("2026-12-23T18:30Z")).to,"2026-12-24");
 assert.equal(validateReportRange(range,"2026-12-24"),"");
 assert.ok(validateReportRange({...range,to:"2026-12-25"},"2026-12-24"));
 assert.ok(validateReportRange({...range,groupBy:"week"},"2026-12-24"));
});
test("list and export share applied filters, no chart grouping or page in export",()=>{
 const f={direction:"CREDIT",source:"DEMO_TOPUP",reference:"  ABCD  "};
 const report=reportListParams(range,f,2),csv=reportListParams(range,f);
 assert.deepEqual(report,{...csv,page:2,limit:25});
 assert.deepEqual(csv,{from:range.from,to:range.to,direction:"CREDIT",source:"DEMO_TOPUP",reference:"abcd"});
 assert.equal(validReference("ABCD"),true);assert.equal(validReference("abc%"),false);
});
test("format currency, counts and source names",()=>{
 assert.equal(adminMoney(123456789),"₹12,34,567.89");assert.equal(adminMoney(undefined),"—");
 assert.equal(count(1250),"1,250");assert.equal(sourceName("WALLET_TRANSFER"),"Wallet transfer");
});

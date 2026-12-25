import test from "node:test";
import assert from "node:assert/strict";
import {validateSecurityFilters,securityParams,pageStats,money} from "../src/features/security/securityCore.js";
const filters={from:"2026-12-01",to:"2026-12-24",operation:"TRANSFER",decision:"BLOCKED"};
test("filters valid and preserve only selected data",()=>{
 assert.equal(validateSecurityFilters(filters,"2026-12-24"),"");
 assert.deepEqual(securityParams(filters,"opaque"),{...filters,limit:25,cursor:"opaque"});
 assert.notEqual(validateSecurityFilters({...filters,operation:"constructor"},"2026-12-24"),"");
 assert.notEqual(validateSecurityFilters({...filters,to:"2026-12-25"},"2026-12-24"),"");
});
test("page metrics scoped to current records and currency formatting",()=>{
 assert.deepEqual(pageStats([{decision:"BLOCKED"},{decision:"FLAGGED"},{decision:"FLAGGED"}]),{total:3,blocked:1,flagged:2});
 assert.equal(money(125050),"₹1,250.50");assert.equal(money(null),"—");
});

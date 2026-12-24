import test from "node:test";
import assert from "node:assert/strict";
import { statementToday, monthRange, validateStatementRange, money, statementFileName, entryLabel } from "../src/features/statements/statementCore.js";

test("IST calendar rolls over before UTC midnight",()=>{
  assert.equal(statementToday(Date.parse("2026-11-30T18:30:00Z")),"2026-12-01");
});
test("monthly range handles leap months and month-to-date",()=>{
  assert.deepEqual(monthRange("2024-02","2026-12-24"),{from:"2024-02-01",to:"2024-02-29"});
  assert.deepEqual(monthRange("2026-12","2026-12-24"),{from:"2026-12-01",to:"2026-12-24"});
  assert.equal(monthRange("2027-01","2026-12-24"),null);
  assert.equal(monthRange("2026-13","2026-12-24"),null);
});
test("custom dates reject invalid, future, reversed and overlong",()=>{
  for(const range of [{from:"2026-02-30",to:"2026-03-01"},{from:"2026-12-01",to:"2026-12-25"},
    {from:"2026-12-23",to:"2026-12-01"},{from:"2025-01-01",to:"2026-12-24"}]) assert.ok(validateStatementRange(range,"2026-12-24"));
  assert.equal(validateStatementRange({from:"2026-12-01",to:"2026-12-24"},"2026-12-24"),"");
});
test("format exact paise, download filename and ledger source",()=>{
  assert.equal(money(250050),"₹2,500.50"); assert.equal(money(0),"₹0.00"); assert.equal(money(undefined),"—");
  assert.equal(statementFileName({from:"2026-12-01",to:"2026-12-24"},"pdf"),"FinFlow-statement-2026-12-01-to-2026-12-24.pdf");
  assert.equal(entryLabel("WALLET_TRANSFER","CREDIT"),"Money received");
});

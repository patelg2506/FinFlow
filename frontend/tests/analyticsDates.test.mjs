import test from "node:test";
import assert from "node:assert/strict";
import { todayIST, presetRange, validateRange } from "../src/features/analytics/analyticsDates.js";

const NOW = Date.parse("2026-12-23T20:00:00Z");
test("IST date rollover works independently of device timezone", () => {
  assert.equal(todayIST(NOW),"2026-12-24");
});
test("7 and 30 day presets include the final calendar date", () => {
  assert.deepEqual(presetRange(7,NOW),{from:"2026-12-18",to:"2026-12-24",groupBy:"auto"});
  assert.deepEqual(presetRange(30,NOW),{from:"2026-11-25",to:"2026-12-24",groupBy:"auto"});
});
test("custom range validation handles invalid, reversed, future and overlong dates", () => {
  const today="2026-12-24";
  assert.equal(validateRange({from:"2026-12-01",to:"2026-12-24"},today),"");
  for(const pair of [{from:"",to:today},{from:"2026-02-30",to:today},{from:today,to:"2026-12-23"},
    {from:today,to:"2026-12-25"},{from:"2024-01-01",to:today}]) assert.ok(validateRange(pair,today));
});

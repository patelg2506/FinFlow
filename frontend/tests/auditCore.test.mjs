import test from "node:test";
import assert from "node:assert/strict";
import { validateAuditDraft,auditParams,actionLabel } from "../src/features/auditLogs/auditCore.js";
const draft={from:"2026-12-01",to:"2026-12-23",action:"LOGIN",outcome:"DENIED",searchBy:"actorId",search:"ABCDEF0123456789ABCDEF01"};
test("valid filters, normalized search and cursor",()=>{
 assert.equal(validateAuditDraft(draft,"2026-12-23"),"");
 assert.deepEqual(auditParams(draft,"cursor"),{from:draft.from,to:draft.to,limit:25,action:"LOGIN",outcome:"DENIED",actorId:"abcdef0123456789abcdef01",cursor:"cursor"});
 assert.equal(actionLabel("LOGIN"),"Login");
});
test("invalid filter or date is rejected",()=>{
 for(const overrides of [{search:"x"},{action:"toString"},{outcome:"bad"},{to:"2026-12-30"},{from:"2026-12-24"},{searchBy:"email"}])assert.notEqual(validateAuditDraft({...draft,...overrides},"2026-12-23"),"");
});

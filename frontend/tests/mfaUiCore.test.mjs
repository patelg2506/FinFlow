import test from "node:test";
import assert from "node:assert/strict";
import {validTotp,validRecovery,validateFactor,loginDestination} from "../src/features/mfa/mfaUiCore.js";
test("validate six-digit codes including leading zero and recovery codes",()=>{
 assert.equal(validTotp("001234"),true);assert.equal(validTotp("1234"),false);assert.equal(validTotp(123456),false);
 assert.equal(validRecovery("ABCD-EF01-2345-6789-ABCD-EF01-2345-6789"),true);
 assert.equal(validateFactor("RECOVERY","123456"),false);assert.equal(validateFactor("OTHER","123456"),false);
});
test("admin without enrolled factor is routed to settings",()=>{
 assert.equal(loginDestination({role:"ADMIN",mfaEnabled:false}),"/settings/security");
 assert.equal(loginDestination({role:"ADMIN",mfaEnabled:true}),"/admin");
 assert.equal(loginDestination({role:"USER",mfaEnabled:false}),"/dashboard");
});

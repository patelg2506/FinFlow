import test from "node:test";
import assert from "node:assert/strict";
import {base32,hotp,matchTotp,readMfaKey,createMfaCrypto,normalizeRecovery,opaque,hashOpaque,otpauthUri,validClaims,matchesIdentity,versionFilter,sessionFilter,transactionPayload,transactionBinding,grantFilter,reserveVerificationQuota,consumeBoundGrant} from "../src/mfa/mfaCore.js";
import {classifyRoute,AUDIT_EFFECTS} from "../src/audit/auditCore.js";
import {authenticateSocket} from "../src/socket/notificationGateway.core.js";
const secret=Buffer.from("12345678901234567890"),uid="0123456789abcdef01234567",sid="a1000000-0000-4000-8000-000000000001",
 key="b1000000-0000-4000-8000-000000000001",bid="c1000000-0000-4000-8000-000000000001";
const claims={type:"access",sub:uid,sid,mv:2,mfa:true};
const policy=createMfaCrypto(Buffer.alloc(32,4));
test("RFC 4648 base32 vectors and otpauth format",()=>{
 assert.equal(base32(Buffer.from("foobar")),"MZXW6YTBOI");
 assert.equal(base32(secret),"GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
 assert.match(otpauthUri(secret,"test@example.invalid"),/^otpauth:\/\/totp\/FinFlow%3Atest%40example\.invalid\?secret=/);
 assert.match(otpauthUri(secret,"x"),/&algorithm=SHA1&digits=6&period=30$/);
});
test("RFC 4226 HOTP test vectors",()=>{
 const expected=["755224","287082","359152","969429","338314","254676","287922","162583","399871","520489"];
 expected.forEach((value,step)=>assert.equal(hotp(secret,step),value));
});
test("RFC 6238 SHA1 eight-digit test vectors including post-2038 counter",()=>{
 for(const [seconds,expected] of [[59,"94287082"],[1111111109,"07081804"],[1111111111,"14050471"],[1234567890,"89005924"],[2000000000,"69279037"],[20000000000,"65353130"]])
 assert.equal(hotp(secret,Math.floor(seconds/30),{digits:8}),expected);
});
test("TOTP clock drift window and rejection of consumed or expired steps",()=>{
 const step=1000,now=step*30000;
 assert.equal(matchTotp(secret,hotp(secret,step),now),step);
 assert.equal(matchTotp(secret,hotp(secret,step-1),now),step-1);
 assert.equal(matchTotp(secret,hotp(secret,step+1),now),step+1);
 assert.equal(matchTotp(secret,hotp(secret,step),now,step),null);
 assert.equal(matchTotp(secret,hotp(secret,step-2),now),null);
 for(const invalid of ["",123456,"12345","1234567","abcdefgh",{}])assert.equal(matchTotp(secret,invalid,now),null);
});
test("encryption randomized and integrity/user binding checked",()=>{
 const a=policy.seal(secret,uid),b=policy.seal(secret,uid);assert.notEqual(a,b);assert.deepEqual(policy.open(a,uid),secret);
 assert.throws(()=>policy.open(a,"other"));
 const p=a.split(".");const tamper=Buffer.from(p[2],"base64url");tamper[0]^=1;p[2]=tamper.toString("base64url");
 assert.throws(()=>policy.open(p.join("."),uid));
 assert.throws(()=>createMfaCrypto(Buffer.alloc(32,5)).open(a,uid));
});
test("MFA key must be a 32-byte hex key",()=>{
 assert.equal(readMfaKey("aa".repeat(32)).length,32);
 for(const x of [undefined,"", "a".repeat(63),"g".repeat(64),Buffer.alloc(32)])assert.throws(()=>readMfaKey(x));
});
test("recovery codes are random, one-way account-bound digests",()=>{
 const {codes,hashes}=policy.recoveryCodes(uid);
 assert.equal(codes.length,10);assert.equal(new Set(codes).size,10);assert.equal(new Set(hashes).size,10);
 assert.equal(policy.recoveryDigest(codes[0].toLowerCase().replace(/-/g,""),uid),hashes[0]);
 assert.notEqual(policy.recoveryDigest(codes[0],"other"),hashes[0]);assert.equal(normalizeRecovery("123"),null);
 assert.ok(!hashes.includes(codes[0]));
});
test("new tokens require session id, version and factor state; legacy access rejected",()=>{
 assert.equal(validClaims(claims),true);
 for(const c of [{...claims,mv:undefined},{...claims,sid:""},{...claims,mfa:undefined},{...claims,type:"refresh"},{...claims,sub:"fake"}])assert.equal(validClaims(c),false);
 const user={role:"ADMIN",status:"ACTIVE",mfaVersion:2,mfaEnabled:true};
 assert.equal(matchesIdentity(claims,user),true);assert.equal(matchesIdentity({...claims,mv:1},user),false);
 assert.equal(matchesIdentity({...claims,mfa:false},user),false);assert.equal(matchesIdentity(claims,{...user,status:"BLOCKED"}),false);
 assert.deepEqual(versionFilter(0),{$or:[{mfaVersion:0},{mfaVersion:{$exists:false}}]});
 const f=sessionFilter(claims,new Date(1000));assert.equal(f.mfaVersion,2);assert.equal(f.refreshSessions.$elemMatch.sessionId,sid);
});
test("amount normalization and exact transaction binding",()=>{
 const p=transactionPayload({operation:"TRANSFER",amount:"25.00",key,beneficiaryId:bid});
 assert.equal(p.amountPaise,2500);assert.equal(transactionBinding(p),transactionBinding(transactionPayload({operation:"TRANSFER",amount:"25",key,beneficiaryId:bid})));
 for(const changed of [{amountPaise:2501},{key:sid},{beneficiaryId:sid},{operation:"DEBIT",beneficiaryId:null}])assert.notEqual(transactionBinding({...p,...changed}),transactionBinding(p));
 for(const invalid of [{amount:1},{amount:"1e2"},{amount:"0.01"},{beneficiaryId:"bad"},{key:"bad"}])assert.throws(()=>transactionPayload({operation:"TRANSFER",amount:"25",key,beneficiaryId:bid,...invalid}));
 assert.throws(()=>transactionPayload({operation:"TOPUP",amount:"25",key,beneficiaryId:bid}));
});
test("grant update filter binds owner, session, version, expiry, token and payload",()=>{
 const token=opaque(),p={operation:"DEBIT",amountPaise:100,key},now=new Date();
 const f=grantFilter(claims,p,token,now);assert.equal(f._id,uid);assert.equal(f.mfaVersion,2);assert.equal(f.mfaEnabled,true);
 assert.equal(f["mfaTransaction.sessionId"],sid);assert.equal(f["mfaTransaction.tokenHash"],hashOpaque(token));
 assert.equal(f["mfaTransaction.binding"],transactionBinding(p));assert.equal(f["mfaTransaction.expiresAt"].$gt,now);
 assert.ok(!JSON.stringify(f).includes(token));assert.throws(()=>grantFilter(claims,p,"secret"),{statusCode:403});
});
test("grant consumption is single-use; mismatch cannot clear valid grant",async()=>{
 const token=opaque(),p={operation:"DEBIT",amountPaise:100,key};let stored=transactionBinding(p);
 const update=async(f,u)=>{
  assert.deepEqual(u,{$unset:{mfaTransaction:1}});
  if(f["mfaTransaction.binding"]!==stored)return {modifiedCount:0};
  stored=null;return {modifiedCount:1};
 };
 await assert.rejects(consumeBoundGrant(update,claims,{...p,amountPaise:101},token),{statusCode:403});
 await consumeBoundGrant(update,claims,p,token);
 await assert.rejects(consumeBoundGrant(update,claims,p,token),{statusCode:403});
 await assert.rejects(consumeBoundGrant(update,{...claims,mfa:false},p,token),{statusCode:403});
});
test("shared account quota uses conditional atomic bucket reset and capped increment",async()=>{
 let bucket=-1,count=0;const base={_id:uid,mfaVersion:2};
 async function update(f,u){
  if(u.$set){if(bucket>=u.$set.mfaAttemptBucket)return {modifiedCount:0};bucket=u.$set.mfaAttemptBucket;count=1;return {modifiedCount:1};}
  assert.equal(f._id,uid);assert.equal(f.mfaAttemptCount.$lt,10);
  if(f.mfaAttemptBucket!==bucket||count>=10)return {modifiedCount:0};
  count++;return {modifiedCount:1};
 }
 for(let i=0;i<10;i++)await reserveVerificationQuota(update,base,0);
 await assert.rejects(reserveVerificationQuota(update,base,0),{statusCode:429});
 await reserveVerificationQuota(update,base,300000);assert.equal(count,1);
});
test("MFA audit routes and effects are allowlisted",()=>{
 assert.equal(classifyRoute("POST","/api/v1/auth/2fa/login/verify").action,"MFA_LOGIN_VERIFY");
 assert.equal(classifyRoute("POST","/api/v1/auth/2fa/transaction/authorize").action,"TRANSACTION_AUTHORIZE");
 assert.ok(AUDIT_EFFECTS.includes("MFA_ENABLED"));
});
test("production socket lookup denies revoked sessions; unenrolled admin cannot join security room",async()=>{
 const decoded={...claims,exp:100};const deps={now:()=>1000,verify:()=>decoded};
 await assert.rejects(authenticateSocket("token",{...deps,lookupSession:async()=>null}));
 const a=await authenticateSocket("token",{...deps,lookupSession:async()=>({status:"ACTIVE",role:"ADMIN",mfaEnabled:false})});
 assert.notEqual(a.isAdmin,true);
 const b=await authenticateSocket("token",{...deps,lookupSession:async()=>({status:"ACTIVE",role:"ADMIN",mfaEnabled:true})});
 assert.equal(b.isAdmin,true);assert.equal(b.claims.sid,sid);
});

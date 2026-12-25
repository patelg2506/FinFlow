import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {readRiskPolicy,istDayStart,evaluateRisk,createRiskGuard,RiskBlockedError} from "../src/security/riskCore.js";
import {createLoginGate} from "../src/security/loginGate.js";
import {securityEvent} from "../src/security/eventCore.js";
import {parseSecurityFilters,buildSecurityQuery,createSecurityQueryService} from "../src/security/securityQuery.js";
import {classifyRoute} from "../src/audit/auditCore.js";
import {authenticateSocket,bindNotificationSockets,sendSecurityChange,SECURITY_ROOM,notificationRoom} from "../src/socket/notificationGateway.core.js";
const now=Date.parse("2026-12-24T09:00:00Z"),policy=readRiskPolicy(),id="0123456789abcdef01234567",uuid="a1000000-0000-4000-8000-000000000001";
const row=(direction,source,amount,ms=now-60000)=>({direction,source,amount_paise:amount,created_epoch:ms/1000});
const evaluate=(rows,operation,amountPaise)=>evaluateRisk({rows,operation,amountPaise,now,policy});
test("strict environment controls and paise defaults",()=>{
 assert.equal(policy.dailyOutgoing,5000000);assert.equal(policy.velocityMax,5);assert.equal(readRiskPolicy({SECURITY_VELOCITY_MAX:"2"}).velocityMax,2);
 for(const value of ["-1","0","2.1","Infinity","1e4","101",""])assert.throws(()=>readRiskPolicy({SECURITY_VELOCITY_MAX:value}));
});
test("IST midnight, inclusive daily boundary, debit and transfer combined",()=>{
 assert.equal(new Date(istDayStart(now)).toISOString(),"2026-12-23T18:30:00.000Z");
 const rows=[row("DEBIT","DEMO_SPEND",2000000,istDayStart(now)),row("DEBIT","WALLET_TRANSFER",2000000,istDayStart(now)+60000),row("DEBIT","DEMO_SPEND",5000000,istDayStart(now)-1)];
 assert.notEqual(evaluate(rows,"TRANSFER",1000000).decision,"BLOCKED");
 assert.equal(evaluate(rows,"DEBIT",1000001).decision,"BLOCKED");
 assert.ok(evaluate(rows,"TRANSFER",1000001).reasons.includes("DAILY_OUTGOING_LIMIT"));
});
test("top-up limit counts own top-ups, not received credit",()=>{
 const rows=[row("CREDIT","DEMO_TOPUP",9500000),row("CREDIT","WALLET_TRANSFER",5000000)];
 assert.notEqual(evaluate(rows,"TOPUP",500000).decision,"BLOCKED");
 assert.equal(evaluate(rows,"TOPUP",500001).decision,"BLOCKED");
 assert.notEqual(evaluate(rows,"DEBIT",100).decision,"BLOCKED");
});
test("shared velocity counts five initiated operations but excludes incoming transfer",()=>{
 const rows=Array.from({length:4},(_,i)=>row(i===0?"CREDIT":"DEBIT",i===0?"DEMO_TOPUP":"WALLET_TRANSFER",100));
 rows.push(row("CREDIT","WALLET_TRANSFER",1000),row("DEBIT","DEMO_SPEND",100,now-policy.velocityMs-1));
 assert.notEqual(evaluate(rows,"DEBIT",100).decision,"BLOCKED");
 rows.push(row("DEBIT","DEMO_SPEND",100,now-policy.velocityMs));
 assert.equal(evaluate(rows,"DEBIT",100).decision,"BLOCKED");
 assert.ok(evaluate(rows,"DEBIT",100).reasons.includes("VELOCITY_LIMIT"));
});
test("large amount flag and bounded score are not probability",()=>{
 assert.equal(evaluate([],"TRANSFER",2499999).decision,"ALLOW");
 assert.deepEqual(evaluate([],"TRANSFER",2500000),{operation:"TRANSFER",decision:"FLAGGED",score:35,reasons:["LARGE_AMOUNT"],amountPaise:2500000});
 assert.equal(evaluate(Array.from({length:5},()=>row("DEBIT","DEMO_SPEND",1000000)),"TRANSFER",5000000).score,100);
});
test("guard queries current locked ledger and blocks before money change",async()=>{
 let count=0;
 const db={async execute(sql,params){
  count++;
  if(count===1){assert.match(sql,/UNIX_TIMESTAMP\(NOW\(3\)\)/);return [[{now_epoch:now/1000}]];}
  assert.match(sql,/FOR UPDATE/);assert.match(sql,/wallet_id = \?/);assert.equal(params[0],"wallet");assert.equal(params[1],istDayStart(now)/1000);
  return [[row("DEBIT","WALLET_TRANSFER",5000000)]];
 }};
 await assert.rejects(createRiskGuard(policy)(db,{walletId:"wallet",operation:"DEBIT",amountPaise:100}),e=>e instanceof RiskBlockedError&&e.statusCode===429);
 assert.equal(count,2);
});
test("guard fails closed if storage query fails",async()=>{
 await assert.rejects(createRiskGuard(policy)({execute:async()=>{throw Error("storage unavailable");}},{walletId:"x",operation:"TOPUP",amountPaise:100}),/storage unavailable/);
});
test("login account counter reserves concurrent checks and resets on success",()=>{
 let ms=0;const gate=createLoginGate({clock:()=>ms,maxFailures:2,windowMs:1000,lockMs:5000});
 const a=gate.begin("TEST@example.com"),b=gate.begin("test@example.com");
 assert.ok(a.allowed&&b.allowed);assert.equal(gate.begin("test@example.com").allowed,false);
 assert.equal(a.finish("failure").locked,false);assert.equal(b.finish("success").locked,false);
 const c=gate.begin("test@example.com");assert.ok(c.allowed);c.finish("neutral");assert.equal(c.finish("failure").locked,false);
});
test("lockout starts at threshold, denied requests do not extend it, unknown account same path",()=>{
 let ms=0;const gate=createLoginGate({clock:()=>ms,maxFailures:2,windowMs:1000,lockMs:5000});
 assert.equal(gate.begin("x@example.com").finish("failure").locked,false);
 assert.equal(gate.begin("X@example.com").finish("failure").locked,true);
 assert.equal(gate.begin("x@example.com").retryAfter,5);
 ms=4000;assert.equal(gate.begin("x@example.com").retryAfter,1);
 ms=5000;assert.ok(gate.begin("x@example.com").allowed);
});
test("bounded distinct account keys; neutral release and expiry",()=>{
 let ms=0;const gate=createLoginGate({clock:()=>ms,maxEntries:1,windowMs:1000});
 gate.begin("a@example.com").finish("neutral");assert.equal(gate.begin("b@example.com").allowed,false);
 ms=61000;assert.ok(gate.begin("b@example.com").allowed);assert.equal(gate.size(),1);
});
test("security event retains only allowlisted data",()=>{
 const e=securityEvent({operation:"TRANSFER",decision:"BLOCKED",score:90,reasons:["VELOCITY_LIMIT"],actorId:id,requestId:uuid,amountPaise:100,body:{password:"PRIVATE"},email:"PRIVATE"});
 assert.equal(e.actorId,id);assert.equal(e.requestId,uuid);assert.equal(e.reference,null);assert.ok(!JSON.stringify(e).includes("PRIVATE"));
 assert.equal(securityEvent({...e,reasons:["PRIVATE"]}),null);
});
test("query rejects invalid filters; query and projection do not expose secrets",async()=>{
 for(const q of [{decision:"bad"},{operation:{$ne:null}},{limit:"101"},{cursor:"invalid"},{email:"private"}])assert.throws(()=>parseSecurityFilters(q,now),{statusCode:400});
 const f=parseSecurityFilters({operation:"LOGIN",decision:"BLOCKED",limit:"1"},now);
 assert.equal(buildSecurityQuery(f).operation,"LOGIN");
 const record={_id:id,occurredAt:new Date(now),operation:"LOGIN",decision:"BLOCKED",score:70,reasons:["LOGIN_LOCKOUT"],password:"PRIVATE"};
 const service=createSecurityQueryService(async(q,l)=>{assert.equal(l,2);return [record,{...record,_id:"1123456789abcdef01234567"}];});
 const result=await service.list(f);assert.equal(result.pagination.hasNextPage,true);assert.ok(!JSON.stringify(result).includes("PRIVATE"));
 const next=parseSecurityFilters({cursor:result.pagination.nextCursor},now);assert.equal(buildSecurityQuery(next).$or[1]._id.$lt,id);
});
test("security feed access is audited",()=>assert.equal(classifyRoute("GET","/api/v1/admin/security/events").action,"ADMIN_SECURITY_VIEW"));
test("admin socket uses current DB role, client-supplied role ignored",async()=>{
 const deps={now:()=>1000,verify:()=>({type:"access",sub:id,exp:60}),findAccount:async()=>({status:"ACTIVE",role:"ADMIN"})};
 assert.equal((await authenticateSocket("valid",deps)).isAdmin,true);
 const io=new EventEmitter();io.use=fn=>io.middleware=fn;bindNotificationSockets(io,deps);
 const socket=new EventEmitter();socket.data={};socket.handshake={auth:{token:"valid",role:"USER"}};const joined=[];
 socket.join=async room=>joined.push(room);socket.disconnect=()=>socket.emit("disconnect");
 await new Promise((resolve,reject)=>io.middleware(socket,e=>e?reject(e):resolve()));
 await io.listeners("connection")[0](socket);assert.deepEqual(joined,[notificationRoom(id),SECURITY_ROOM]);socket.disconnect();
});
test("security signals contain no event details",()=>{
 const emissions=[];sendSecurityChange({to(room){return {emit(name,payload){emissions.push({room,name,payload});}}}});
 assert.deepEqual(emissions,[{room:SECURITY_ROOM,name:"security:changed",payload:{changed:true}}]);
});

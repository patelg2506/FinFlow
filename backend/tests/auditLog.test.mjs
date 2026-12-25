import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { classifyRoute,maskPeerIp,browserFamily,createRequestAudit,setAuditActor,setAuditEffect,createAuditWriter } from "../src/audit/auditCore.js";
import { parseAuditFilters,encodeAuditCursor,decodeAuditCursor } from "../src/validations/auditLog.validation.js";
import { buildAuditQuery,createAuditLogService } from "../src/services/auditLog.service.js";
import { authorize } from "../src/middleware/authorize.middleware.js";
const id="0123456789abcdef01234567", requestId="a1000000-0000-4000-8000-000000000001", correlationId="b1000000-0000-4000-8000-000000000001";
const at=new Date("2026-12-23T10:00:00.000Z"),now=at.getTime();
test("allowlisted route templates never expose dynamic path segments",()=>{
 assert.deepEqual(classifyRoute("PATCH","/API/v1/admin/users/private/status/"),{action:"ADMIN_STATUS_CHANGE",route:"/api/v1/admin/users/:id/status",method:"PATCH"});
 assert.equal(classifyRoute("GET","/graphql"),null);
});
test("coarsen network and client identifiers",()=>{
 assert.equal(maskPeerIp("192.0.2.7"),"192.0.2.0/24");
 assert.equal(maskPeerIp("::ffff:192.0.2.7"),"192.0.2.0/24");
 assert.equal(maskPeerIp("::ffff:c000:207"),"192.0.2.0/24");
 assert.equal(maskPeerIp("2001:db8:abcd:1234::abcd"),"2001:db8:abcd::/48");
 assert.equal(maskPeerIp("private"),null);
 assert.equal(browserFamily("Chrome/120 Edg/120"),"Edge");
 assert.equal(browserFamily("secret"),"Other");
});
function scenario(path="/api/v1/auth/login",method="POST"){
 const events=[],headers={};let tick=0;const req={path,method,headers:{"x-correlation-id":correlationId,"user-agent":"PostmanRuntime/7 private","authorization":"Bearer secret","cookie":"secret"},body:{email:"secret@sample.com",password:"secret"},socket:{remoteAddress:"192.0.2.55"}};
 const res=new EventEmitter();res.setHeader=(k,v)=>headers[k]=v;res.statusCode=200;res.writableFinished=true;
 let called=0;createRequestAudit(e=>events.push(e),{newId:()=>requestId,clock:()=>at,monotonic:()=>tick+=5})(req,res,()=>called++);
 assert.equal(called,1);return {req,res,events,headers};
}
test("failed login without verified identity, one event and safe fields",()=>{
 const {res,events,headers}=scenario();res.statusCode=401;res.emit("finish");res.emit("close");
 assert.equal(events.length,1);const e=events[0];assert.equal(e.outcome,"DENIED");assert.equal(e.actorId,null);assert.equal(e.effect,"NONE");
 assert.equal(e.durationMs,5);assert.equal(e.ipPrefix,"192.0.2.0/24");assert.equal(e.browser,"Postman");
 assert.equal(headers["X-Request-Id"],requestId);assert.equal(headers["X-Correlation-Id"],correlationId);assert.ok(!JSON.stringify(e).includes("secret"));
});
test("verified login annotations",()=>{
 const {req,res,events}=scenario();setAuditActor(req,{_id:id,role:"ADMIN",email:"private"});setAuditEffect(req,{effect:"AUTHENTICATED"});res.emit("finish");
 assert.equal(events[0].actorId,id);assert.equal(events[0].actorRole,"ADMIN");assert.equal(events[0].effect,"AUTHENTICATED");
});
test("replay is not another committed operation",()=>{
 const {req,res,events}=scenario("/api/v1/transfers");req.user={id,role:"USER",email:"private"};setAuditEffect(req,{effect:"LEDGER_REPLAYED",targetType:"TRANSFER",targetId:requestId,change:"untrusted"});res.emit("finish");
 assert.equal(events[0].outcome,"REPLAYED");assert.equal(events[0].targetId,requestId);assert.equal(events[0].change,null);
});
test("abort can preserve already confirmed effect",()=>{
 const {req,res,events}=scenario("/api/v1/transfers");setAuditEffect(req,{effect:"LEDGER_COMMITTED",targetType:"TRANSFER",targetId:requestId});res.writableFinished=false;res.emit("close");res.emit("finish");
 assert.equal(events.length,1);assert.equal(events[0].outcome,"ABORTED");assert.equal(events[0].httpStatus,null);assert.equal(events[0].effect,"LEDGER_COMMITTED");
});
test("unknown route receives IDs but no audit event",()=>{
 const {res,events,headers}=scenario("/api/v1/private");res.emit("finish");assert.equal(events.length,0);assert.equal(headers["X-Request-Id"],requestId);
});
test("writer bounds concurrency, reports drops and failed writes",async()=>{
 let release;const wait=new Promise(resolve=>release=resolve);const warnings=[];
 const writer=createAuditWriter(async e=>{await wait;if(e.fail)throw Error("private");},{maxPending:2,warn:m=>warnings.push(m),now:()=>100});
 assert.equal(writer.offer({}),true);assert.equal(writer.offer({fail:true}),true);assert.equal(writer.offer({}),false);release();
 assert.equal(await writer.drain(),true);assert.deepEqual(writer.stats(),{pending:0,written:1,failed:1,dropped:1});assert.equal(warnings.length,1);assert.ok(!warnings[0].includes("private"));
});
test("filters validate dates, enums, IDs, pagination and reject injection",()=>{
 const f=parseAuditFilters({action:"LOGIN",outcome:"DENIED",actorId:id,limit:"100"},now);
 assert.equal(f.action,"LOGIN");assert.equal(f.limit,100);assert.equal(f.timezone,"Asia/Kolkata");
 for(const query of [{limit:"101"},{limit:"-1"},{action:"$ne"},{actorId:{$ne:null}},{requestId:"x"},{from:"2026-01-01"},{cursor:"not-json"},{outcome:"x"},{groupBy:"day"}])assert.throws(()=>parseAuditFilters(query,now),{statusCode:400});
});
test("cursor roundtrip and time plus ID keyset",()=>{
 const cursor=encodeAuditCursor({_id:id,occurredAt:at});
 assert.deepEqual(decodeAuditCursor(cursor),{at,id});
 const f=parseAuditFilters({cursor,requestId},now);const query=buildAuditQuery(f);
 assert.deepEqual(query.$or,[{occurredAt:{$lt:at}},{occurredAt:at,_id:{$lt:id}}]);assert.equal(query.requestId,requestId);
 assert.throws(()=>parseAuditFilters({from:"2026-12-01",to:"2026-12-02",cursor},now),{statusCode:400});
});
test("list fetches one extra record, returns next cursor and only safe DTO fields",async()=>{
 const row={_id:id,occurredAt:at,requestId,action:"LOGIN",password:"secret",body:{secret:true}};
 const f=parseAuditFilters({limit:"1"},now);const service=createAuditLogService(async(q,n)=>{assert.equal(n,2);assert.ok(q.occurredAt.$gte instanceof Date);return [row,{...row,_id:"1123456789abcdef01234567"}];});
 const result=await service.list(f);assert.equal(result.items.length,1);assert.equal(result.pagination.hasNextPage,true);assert.equal(decodeAuditCursor(result.pagination.nextCursor).id,id);assert.ok(!JSON.stringify(result).includes("secret"));
});
test("existing role gate rejects missing and regular user, permits admin",()=>{
 for(const [user,expected] of [[null,401],[{role:"USER"},403],[{role:"ADMIN"},200]]){
  let status=0;const res={status(n){status=n;return this;},json(){}};authorize("ADMIN")({user},res,()=>status=200);assert.equal(status,expected);
 }
});

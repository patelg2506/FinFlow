import { randomUUID } from "node:crypto";
import { isIP } from "node:net";

const fixed = [
  ["POST","/api/v1/auth/register","REGISTER"],
  ["POST","/api/v1/auth/login","LOGIN"],
  ["POST","/api/v1/auth/2fa/login/verify","MFA_LOGIN_VERIFY"],
  ["POST","/api/v1/auth/2fa/setup","MFA_SETUP"],
  ["POST","/api/v1/auth/2fa/confirm","MFA_CONFIRM"],
  ["POST","/api/v1/auth/2fa/disable","MFA_DISABLE"],
  ["POST","/api/v1/auth/2fa/transaction/authorize","TRANSACTION_AUTHORIZE"],
  ["POST","/api/v1/auth/logout","LOGOUT"],
  ["POST","/api/v1/auth/refresh","REFRESH"],
  ["POST","/api/v1/wallet/add-money","WALLET_CREDIT"],
  ["POST","/api/v1/transactions/debit","WALLET_DEBIT"],
  ["POST","/api/v1/transfers","TRANSFER"],
  ["POST","/api/v1/beneficiaries","BENEFICIARY_CREATE"],
  ["GET","/api/v1/transactions/export","TRANSACTION_EXPORT"],
  ["GET","/api/v1/statements/pdf","STATEMENT_PDF"],
  ["GET","/api/v1/statements/csv","STATEMENT_CSV"],
  ["GET","/api/v1/admin/reports/transactions/csv","ADMIN_REPORT_EXPORT"],
  ["GET","/api/v1/admin/audit-logs","ADMIN_AUDIT_VIEW"],
  ["GET","/api/v1/admin/security/events","ADMIN_SECURITY_VIEW"],
];
const dynamic = [
  ["PATCH",/^\/api\/v1\/beneficiaries\/[^/]+$/,"BENEFICIARY_UPDATE","/api/v1/beneficiaries/:id"],
  ["DELETE",/^\/api\/v1\/beneficiaries\/[^/]+$/,"BENEFICIARY_DELETE","/api/v1/beneficiaries/:id"],
  ["PATCH",/^\/api\/v1\/admin\/users\/[^/]+\/status$/,"ADMIN_STATUS_CHANGE","/api/v1/admin/users/:id/status"],
  ["PATCH",/^\/api\/v1\/admin\/users\/[^/]+\/role$/,"ADMIN_ROLE_CHANGE","/api/v1/admin/users/:id/role"],
];
export const AUDIT_ACTIONS = Object.freeze([...fixed.map(r=>r[2]),...dynamic.map(r=>r[2])]);
export const AUDIT_OUTCOMES = Object.freeze(["SUCCESS","REPLAYED","DENIED","FAILED","ABORTED"]);
export const AUDIT_EFFECTS = Object.freeze(["NONE","USER_CREATED","AUTHENTICATED","TOKEN_ROTATED","SESSION_REVOKED","NO_VERIFIED_SESSION","MFA_CHALLENGE_ISSUED","MFA_SETUP_STARTED","MFA_ENABLED","MFA_DISABLED","TRANSACTION_AUTHORIZED",
  "LEDGER_COMMITTED","LEDGER_REPLAYED","BENEFICIARY_CHANGED","USER_STATUS_CHANGED","USER_ROLE_CHANGED"]);
export const BROWSER_FAMILIES = Object.freeze(["Edge","Opera","Chrome","Firefox","Safari","Postman","curl","Other","Unknown"]);
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;
export function classifyRoute(method,path) {
  if(typeof path!=="string")return null;
  const clean=path.toLowerCase().replace(/\/$/,"");
  const exact=fixed.find(r=>r[0]===method&&r[1]===clean);
  if(exact)return {action:exact[2],route:exact[1],method};
  const match=dynamic.find(r=>r[0]===method&&r[1].test(clean));
  return match?{action:match[2],route:match[3],method}:null;
}
export function objectId(value) {
  // Only accept primitive IDs or actual BSON/ODM IDs with toHexString.
  const text=typeof value==="string"?value:(value&&typeof value.toHexString==="function"?value.toHexString():null);
  return typeof text==="string"&&OBJECT_ID_RE.test(text)?text.toLowerCase():null;
}
export const uuid = value => typeof value==="string"&&UUID_RE.test(value)?value.toLowerCase():null;

export function maskPeerIp(input) {
  if(typeof input!=="string")return null;
  // Direct TCP peer, not user-controlled forwarding headers.
  let ip=input.split("%")[0].toLowerCase();
  if(ip.startsWith("::ffff:")&&isIP(ip.slice(7))===4)ip=ip.slice(7);
  if(isIP(ip)===4)return ip.split(".").slice(0,3).join(".")+".0/24";
  if(isIP(ip)!==6)return null;
  // Canonicalize (also converts embedded IPv4) using the built-in IPv6 URL parser.
  try {
    const canonical=new URL("http://["+ip+"]/").hostname.slice(1,-1);
    const parts=canonical.split("::");
    const left=parts[0]?parts[0].split(":"):[];
    const right=parts.length===2&&parts[1]?parts[1].split(":"):[];
    const expanded=parts.length===2?[...left,...Array(8-left.length-right.length).fill("0"),...right]:left;
    // IPv4-mapped hex representation: mask on IPv4 prefix rather than IPv6 all-zero prefix.
    if(expanded.slice(0,5).every(v=>parseInt(v,16)===0)&&parseInt(expanded[5],16)===0xffff) {
      const a=parseInt(expanded[6],16),b=parseInt(expanded[7],16);
      return [a>>8,a&255,b>>8,0].join(".")+"/24";
    }
    return expanded.slice(0,3).map(v=>parseInt(v,16).toString(16)).join(":")+"::/48";
  }catch{return null;}
}
export function browserFamily(value) {
  if(typeof value!=="string"||!value)return "Unknown";
  const ua=value.slice(0,512);
  if(/PostmanRuntime/i.test(ua))return "Postman";
  if(/curl\//i.test(ua))return "curl";
  if(/Edg(?:e|A|iOS)?\//i.test(ua))return "Edge";
  if(/OPR\/|Opera/i.test(ua))return "Opera";
  if(/FxiOS\/|Firefox\//i.test(ua))return "Firefox";
  if(/Chrome\/|CriOS\//i.test(ua))return "Chrome";
  if(/Safari\//i.test(ua))return "Safari";
  return "Other";
}

const contextKey=Symbol("FinFlowAuditContext");
function actor(user) {
  const id=objectId(user?.id??user?._id);
  return id?{id,role:["USER","ADMIN"].includes(user.role)?user.role:null}:null;
}
// Controller-only annotations. Never pass req.body or an unverified JWT here.
export function setAuditActor(req, verifiedUser) {
  try { if(req[contextKey])req[contextKey].actor=actor(verifiedUser); } catch { /* auditing must not break business operations */ }
}
export function setAuditEffect(req,{effect,targetType,targetId,change}={}) {
  const ctx=req[contextKey];
  if(!ctx||!AUDIT_EFFECTS.includes(effect))return;
  try {
    const type=["USER","LEDGER","TRANSFER","BENEFICIARY"].includes(targetType)?targetType:null;
    const id=type==="USER"?objectId(targetId):type?uuid(targetId):null;
    ctx.effect=effect;
    ctx.targetType=id?type:null;
    ctx.targetId=id;
    ctx.change=["ACTIVE","BLOCKED","ADMIN","USER"].includes(change)?change:null;
  }catch{ /* never disrupt business operation */ }
}
export function auditOutcome(status,aborted,effect) {
  if(aborted)return "ABORTED";
  if(status>=200&&status<300)return effect==="LEDGER_REPLAYED"?"REPLAYED":"SUCCESS";
  if([401,403,429].includes(status))return "DENIED";
  return "FAILED";
}

// Dependency injection: attach once before body parsing, auth and routing.
// Only allowlisted metadata is persisted; never serialize request/response objects.
export function createRequestAudit(offer,{newId=randomUUID,clock=()=>new Date(),monotonic=()=>performance.now()}={}) {
  return (req,res,next)=>{
    const requestId=newId(),correlationId=uuid(req.headers?.["x-correlation-id"])??requestId;
    req.requestId=requestId;req.correlationId=correlationId;
    res.setHeader("X-Request-Id",requestId);
    res.setHeader("X-Correlation-Id",correlationId);
    const selected=classifyRoute(req.method,req.path);
    if(!selected)return next();
    const started=monotonic(),ipPrefix=maskPeerIp(req.socket?.remoteAddress),browser=browserFamily(req.headers?.["user-agent"]);
    const ctx={actor:null,effect:"NONE",targetType:null,targetId:null,change:null};
    req[contextKey]=ctx;
    let settled=false;
    const finish=aborted=>{
      if(settled)return;settled=true;
      try{
        const identity=actor(req.user)??ctx.actor;
        const httpStatus=aborted?null:res.statusCode;
        offer({requestId,correlationId,...selected,occurredAt:clock(),
          outcome:auditOutcome(httpStatus,aborted,ctx.effect),httpStatus,
          durationMs:Math.max(0,Math.round(monotonic()-started)),
          actorId:identity?.id??null,actorRole:identity?.role??null,
          effect:ctx.effect,targetType:ctx.targetType,targetId:ctx.targetId,change:ctx.change,
          ipPrefix,browser});
      }catch{ /* best effort; response already ended */ }
    };
    res.once("finish",()=>finish(false));
    res.once("close",()=>finish(!res.writableFinished));
    next();
  };
}

// Bounded asynchronous writes. No unbounded queue, no raw error/record logging.
// Record failed/dropped counters in memory; expose only generic warning in console.
export function createAuditWriter(persist,{maxPending=64,warn=console.warn,now=Date.now}={}) {
  const pending=new Set();let failed=0,dropped=0,written=0,lastWarn=-Infinity;
  const warning=()=>{const time=now();if(time-lastWarn>=60000){lastWarn=time;try{warn("Audit write unavailable or overloaded; check audit storage and capacity.");}catch{}}};
  function offer(event){
    if(pending.size>=maxPending){dropped++;warning();return false;}
    let task;
    task=Promise.resolve().then(()=>persist(event)).then(()=>{written++;},()=>{failed++;warning();}).finally(()=>pending.delete(task));
    pending.add(task);return true;
  }
  async function drain(timeoutMs=3000){
    if(!pending.size)return true;
    let timer;
    try{return await Promise.race([Promise.all([...pending]).then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),timeoutMs);})]);}
    finally{clearTimeout(timer);}
  }
  return {offer,drain,stats:()=>({pending:pending.size,written,failed,dropped})};
}

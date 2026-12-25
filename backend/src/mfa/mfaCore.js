import {createHmac,createHash,randomBytes,createCipheriv,createDecipheriv,timingSafeEqual,hkdfSync} from "node:crypto";
import {parseAmountPaise} from "../utils/walletMoney.js";
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const OBJECT_ID=/^[0-9a-f]{24}$/i;
export const OTP=/^\d{6}$/;
export const OPAQUE=/^[A-Za-z0-9_-]{43}$/;
export const hashOpaque=value=>createHash("sha256").update(value).digest("hex");
export const opaque=()=>randomBytes(32).toString("base64url");
export const fail=(statusCode,message)=>Object.assign(new Error(message),{statusCode});
export function base32(bytes){
 let bits=0,value=0,out="";
 for(const byte of bytes){value=(value<<8)|byte;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-5))&31];bits-=5;}}
 if(bits)out+=alphabet[(value<<(5-bits))&31];return out;
}
export function hotp(bytes,step,{digits=6,algorithm="sha1"}={}){
 if(!Buffer.isBuffer(bytes)||!Number.isSafeInteger(step)||step<0||![6,8].includes(digits))throw Error("Invalid TOTP input");
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));
 const h=createHmac(algorithm,bytes).update(counter).digest(),offset=h.at(-1)&15;
 return String((h.readUInt32BE(offset)&0x7fffffff)%(10**digits)).padStart(digits,"0");
}
// Match current / neighboring step, then globally reject previously accepted counters.
export function matchTotp(bytes,code,now=Date.now(),last=-1){
 if(typeof code!=="string"||!OTP.test(code)||!Number.isFinite(now))return null;
 const step=Math.floor(now/30000);let matched=null;
 for(const candidate of [step-1,step,step+1]){
  if(candidate<0)continue;
  if(timingSafeEqual(Buffer.from(hotp(bytes,candidate)),Buffer.from(code))&&candidate>last)matched=Math.max(matched??-1,candidate);
 }
 return matched;
}
export function readMfaKey(raw){
 if(typeof raw!=="string"||!/^[0-9a-f]{64}$/i.test(raw))throw Error("MFA_MASTER_KEY must be exactly 64 hex characters (32 random bytes)");
 return Buffer.from(raw,"hex");
}
export function createMfaCrypto(master){
 if(!Buffer.isBuffer(master)||master.length!==32)throw Error("MFA key invalid");
 const derive=info=>Buffer.from(hkdfSync("sha256",master,Buffer.from("FinFlow-MFA-v1"),Buffer.from(info),32));
 const enc=derive("totp-encryption"),mac=derive("recovery-hmac");
 function seal(bytes,userId){
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",enc,iv);
  cipher.setAAD(Buffer.from("totp:"+userId));const body=Buffer.concat([cipher.update(bytes),cipher.final()]);
  return [iv,cipher.getAuthTag(),body].map(b=>b.toString("base64url")).join(".");
 }
 function open(value,userId){
  const parts=String(value).split(".");if(parts.length!==3)throw Error("Invalid encrypted secret");
  const [iv,tag,body]=parts.map(x=>Buffer.from(x,"base64url"));
  if(iv.length!==12||tag.length!==16||body.length!==20)throw Error("Invalid encrypted secret");
  const decipher=createDecipheriv("aes-256-gcm",enc,iv);decipher.setAAD(Buffer.from("totp:"+userId));decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body),decipher.final()]);
 }
 function recoveryDigest(code,userId){
  const text=normalizeRecovery(code);if(!text)return null;
  return createHmac("sha256",mac).update("recovery:"+userId+":"+text).digest("hex");
 }
 function recoveryCodes(userId,count=10){
  const codes=Array.from({length:count},()=>randomBytes(16).toString("hex").toUpperCase().match(/.{4}/g).join("-"));
  return {codes,hashes:codes.map(code=>recoveryDigest(code,userId))};
 }
 return {seal,open,recoveryDigest,recoveryCodes};
}
export function normalizeRecovery(value){
 if(typeof value!=="string"||value.length>40)return null;
 const code=value.trim().replace(/-/g,"").toUpperCase();
 return /^[0-9A-F]{32}$/.test(code)?code:null;
}
export function otpauthUri(secret,email){
 const issuer="FinFlow",label=encodeURIComponent(issuer+":"+email);
 return "otpauth://totp/"+label+"?secret="+base32(secret)+"&issuer="+encodeURIComponent(issuer)+"&algorithm=SHA1&digits=6&period=30";
}
export function versionOf(user){return user?.mfaVersion??0;}
export function versionFilter(version){
 if(!Number.isSafeInteger(version)||version<0)throw Error("Invalid session version");
 return version===0?{$or:[{mfaVersion:0},{mfaVersion:{$exists:false}}]}:{mfaVersion:version};
}
export function validClaims(decoded,type="access"){
 return decoded?.type===type&&typeof decoded.sub==="string"&&OBJECT_ID.test(decoded.sub)&&typeof decoded.sid==="string"&&UUID.test(decoded.sid)&&
  Number.isSafeInteger(decoded.mv)&&decoded.mv>=0&&typeof decoded.mfa==="boolean";
}
export function matchesIdentity(claims,user){
 return !!user&&user.status==="ACTIVE"&&["USER","ADMIN"].includes(user.role)&&claims.mv===versionOf(user)&&claims.mfa===Boolean(user.mfaEnabled);
}
export function sessionFilter(claims,now=new Date()){
 return {_id:claims.sub,status:"ACTIVE",...versionFilter(claims.mv),
  refreshSessions:{$elemMatch:{sessionId:claims.sid,expiresAt:{$gt:now}}}};
}
export function strict(body,keys){
 if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).some(k=>!keys.includes(k)))throw fail(400,"Invalid request fields");
}
export function passwordInput(value){
 if(typeof value!=="string"||!value||value.length>72)throw fail(400,"Password required");return value;
}
export function codeInput(value){
 if(typeof value!=="string"||!OTP.test(value))throw fail(400,"Enter a six-digit authenticator code");return value;
}
export function transactionPayload({operation,amount,key,beneficiaryId}){
 if(!["TOPUP","DEBIT","TRANSFER"].includes(operation)||typeof key!=="string"||!UUID.test(key))throw fail(400,"Invalid transaction authorization details");
 if(operation==="TRANSFER"?(typeof beneficiaryId!=="string"||!UUID.test(beneficiaryId)):beneficiaryId!==undefined&&beneficiaryId!==null)throw fail(400,"Invalid beneficiary");
 let amountPaise;
 try{amountPaise=parseAmountPaise(typeof amount==="string"?amount.trim():amount);}catch{throw fail(400,"Invalid amount");}
 return {operation,amountPaise,key:key.toLowerCase(),beneficiaryId:operation==="TRANSFER"?beneficiaryId.toLowerCase():null};
}
export function transactionBinding({operation,amountPaise,key,beneficiaryId}){
 if(!["TOPUP","DEBIT","TRANSFER"].includes(operation)||!Number.isSafeInteger(amountPaise)||amountPaise<100||amountPaise>5000000||typeof key!=="string"||!UUID.test(key)||
  (operation==="TRANSFER"?(typeof beneficiaryId!=="string"||!UUID.test(beneficiaryId)):beneficiaryId!=null))throw fail(400,"Invalid authorization details");
 return hashOpaque(JSON.stringify([operation,amountPaise,key.toLowerCase(),beneficiaryId?.toLowerCase()??null]));
}
export function grantFilter(claims,payload,grant,now=new Date()){
 if(typeof grant!=="string"||!OPAQUE.test(grant))throw fail(403,"Transaction authorization required. Enter a new authenticator code.");
 return {...sessionFilter(claims,now),mfaEnabled:true,"mfaTransaction.tokenHash":hashOpaque(grant),
  "mfaTransaction.binding":transactionBinding(payload),"mfaTransaction.sessionId":claims.sid,"mfaTransaction.expiresAt":{$gt:now}};
}
// Inject storage operations for deterministic tests; MongoDB performs these
// updateOne conditions atomically on one user document in production.
export async function reserveVerificationQuota(updateOne,base,now=Date.now()){
 const bucket=Math.floor(now/300000);
 const first=await updateOne({$and:[base,{$or:[{mfaAttemptBucket:{$lt:bucket}},{mfaAttemptBucket:{$exists:false}}]}]},
  {$set:{mfaAttemptBucket:bucket,mfaAttemptCount:1}});
 if(first.modifiedCount===1)return;
 const next=await updateOne({...base,mfaAttemptBucket:bucket,mfaAttemptCount:{$lt:10}},{$inc:{mfaAttemptCount:1}});
 if(next.modifiedCount!==1)throw fail(429,"Too many verification attempts. Wait a few minutes and retry.");
}
export async function consumeBoundGrant(updateOne,claims,payload,grant,now=new Date()){
 if(!claims.mfa)throw fail(403,"Enable two-factor authentication in Security Settings before making transactions.");
 const result=await updateOne(grantFilter(claims,payload,grant,now),{$unset:{mfaTransaction:1}});
 if(result.modifiedCount!==1)throw fail(403,"Transaction authorization expired, already used, or does not match. Authorize this exact request again.");
}

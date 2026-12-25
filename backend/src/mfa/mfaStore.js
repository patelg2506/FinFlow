import User from "../models/User.js";
import {mfaCrypto} from "./mfaConfig.js";
import {versionFilter,versionOf,matchTotp,fail,sessionFilter,reserveVerificationQuota,consumeBoundGrant} from "./mfaCore.js";
import {claimsFromReq,PRIVATE_FIELDS,lookupSession} from "./sessionService.js";
export const accountFilter=user=>({_id:user._id,status:"ACTIVE",...versionFilter(versionOf(user))});
// Shared persistent per-account quota across factor checks, including different login challenges.
// Fixed 5-minute buckets, at most 10 attempted factor checks per bucket. Successful checks count.
export async function reserveFactorAttempt(user){
 return reserveVerificationQuota((query,update)=>User.updateOne(query,update),accountFilter(user));
}
export async function currentMfaAccount(req,{password=false}={}){
 const claims=claimsFromReq(req);
 const user=await lookupSession(claims,"name email role status mfaEnabled "+PRIVATE_FIELDS+(password?" +passwordHash":""));
 if(!user)throw fail(401,"Session unavailable. Please log in again.");return user;
}
export function verifiedFactor(user,code,method="TOTP"){
 if(!user.mfaEnabled||!user.mfaSecret)throw fail(403,"Enable two-factor authentication in Security Settings.");
 if(method==="RECOVERY"){
  const digest=mfaCrypto.recoveryDigest(code,String(user._id));
  if(!digest||!user.mfaRecoveryHashes?.includes(digest))throw fail(403,"Invalid or already-used verification code.");
  return {filter:{mfaRecoveryHashes:digest},pull:{mfaRecoveryHashes:digest},set:{}};
 }
 const secret=mfaCrypto.open(user.mfaSecret,String(user._id)),step=matchTotp(secret,code,Date.now(),user.mfaLastStep??-1);
 if(step===null)throw fail(403,"Invalid or already-used authenticator code. Wait for a new code.");
 return {filter:{mfaLastStep:{$lt:step}},set:{mfaLastStep:step},pull:{}};
}
export async function consumeTransactionGrant(req,payload){
 return consumeBoundGrant((query,update)=>User.updateOne(query,update),claimsFromReq(req),payload,req.get("X-Transaction-Authorization"));
}
export const currentSessionFilter=req=>sessionFilter(claimsFromReq(req));

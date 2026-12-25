import SecurityEvent from "../models/SecurityEvent.js";
import { createAuditWriter } from "../audit/auditCore.js";
import { publishSecurityChange } from "../socket/notificationSocket.js";
import { securityEvent } from "./eventCore.js";
import { RiskBlockedError } from "./riskCore.js";
const writer=createAuditWriter(async event=>{
 await SecurityEvent.create(event);
 publishSecurityChange();
},{warn:()=>console.warn("Security event storage unavailable or overloaded.")});
export const drainSecurityWrites=ms=>writer.drain(ms);
export function reportSecurityEvent(req,event,reference=null){
 try {
  const sanitized=securityEvent({...event,actorId:req.user?.id,requestId:req.requestId,reference});
  if(sanitized)writer.offer(sanitized);
 }catch{console.warn("Security event recording failed.");}
}
export function reportCommittedRisk(req,risk,reference){
 if(risk?.decision==="FLAGGED")reportSecurityEvent(req,risk,reference);
}
export function reportBlockedRisk(req,error){
 if(error instanceof RiskBlockedError)reportSecurityEvent(req,error.risk);
}
export function reportLoginLockout(req){
 reportSecurityEvent(req,{operation:"LOGIN",decision:"BLOCKED",score:70,reasons:["LOGIN_LOCKOUT"]});
}

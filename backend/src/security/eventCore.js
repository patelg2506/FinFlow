import { objectId,uuid } from "../audit/auditCore.js";
import { DECISIONS,OPERATIONS,REASONS } from "./riskCore.js";
export function securityEvent(input){
 const {operation,decision,score,amountPaise,reference,actorId,requestId,reasons}=input;
 if(!OPERATIONS.includes(operation)||!DECISIONS.includes(decision)||!Number.isInteger(score)||score<0||score>100||
    !Array.isArray(reasons)||!reasons.length||reasons.some(r=>!REASONS.includes(r)))return null;
 return {operation,decision,score,reasons:[...new Set(reasons)],actorId:objectId(actorId),
   requestId:uuid(requestId),reference:uuid(reference),amountPaise:Number.isSafeInteger(amountPaise)&&amountPaise>0?amountPaise:null,
   occurredAt:new Date()};
}

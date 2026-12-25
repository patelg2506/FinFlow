import {presetRange,todayIST,validateRange} from "../analytics/analyticsDates.js";
export {presetRange,todayIST};
export const operations=Object.freeze({TOPUP:"Wallet top-up",DEBIT:"Wallet debit",TRANSFER:"Fund transfer",LOGIN:"Login protection",AUTH:"Authentication traffic"});
export const decisions=Object.freeze({BLOCKED:"Blocked",FLAGGED:"Flagged"});
export const reasons=Object.freeze({DAILY_TOPUP_LIMIT:"Daily top-up limit",DAILY_OUTGOING_LIMIT:"Daily outgoing limit",VELOCITY_LIMIT:"Transaction velocity limit",LARGE_AMOUNT:"Large transaction",RAPID_ACTIVITY:"Rapid wallet activity",LOGIN_LOCKOUT:"Temporary login lockout",AUTH_RATE_LIMIT:"Authentication rate limit"});
export function validateSecurityFilters(draft,today=todayIST()){
 if(!/^20\d\d-\d\d-\d\d$/.test(draft.from)||!/^20\d\d-\d\d-\d\d$/.test(draft.to))return "Choose valid dates.";
 const error=validateRange(draft,today);if(error)return error;
 if(draft.operation&&!Object.hasOwn(operations,draft.operation))return "Invalid operation.";
 if(draft.decision&&!Object.hasOwn(decisions,draft.decision))return "Invalid decision.";
 return "";
}
export function securityParams(filters,cursor){
 return {from:filters.from,to:filters.to,limit:25,...(filters.operation?{operation:filters.operation}:{}),
  ...(filters.decision?{decision:filters.decision}:{}),...(cursor?{cursor}:{})};
}
export function pageStats(items=[]){
 return {total:items.length,blocked:items.filter(x=>x.decision==="BLOCKED").length,flagged:items.filter(x=>x.decision==="FLAGGED").length};
}
export const money=paise=>paise==null?"—":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(paise/100);
export const time=iso=>new Date(iso).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});

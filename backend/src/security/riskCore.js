import { safeDbInteger } from "../utils/walletMoney.js";
const DAY=86400000,IST=19800000;
const settings={
  SECURITY_DAILY_TOPUP_PAISE:[10000000,100,1000000000],
  SECURITY_DAILY_OUTGOING_PAISE:[5000000,100,1000000000],
  SECURITY_VELOCITY_MAX:[5,1,100],
  SECURITY_VELOCITY_MINUTES:[5,1,60],
  SECURITY_LARGE_AMOUNT_PAISE:[2500000,100,1000000000],
};
export function readRiskPolicy(source={}){
 const values={};
 for(const [key,[fallback,min,max]] of Object.entries(settings)){
   const raw=source[key];
   const n=raw===undefined?fallback:(typeof raw==="string"&&/^\d+$/.test(raw)?Number(raw):NaN);
   if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("Invalid security setting: "+key);
   values[key]=n;
 }
 return Object.freeze({dailyTopup:values.SECURITY_DAILY_TOPUP_PAISE,dailyOutgoing:values.SECURITY_DAILY_OUTGOING_PAISE,
   velocityMax:values.SECURITY_VELOCITY_MAX,velocityMs:values.SECURITY_VELOCITY_MINUTES*60000,largeAmount:values.SECURITY_LARGE_AMOUNT_PAISE});
}
export const REASONS=Object.freeze(["DAILY_TOPUP_LIMIT","DAILY_OUTGOING_LIMIT","VELOCITY_LIMIT","LARGE_AMOUNT","RAPID_ACTIVITY","LOGIN_LOCKOUT","AUTH_RATE_LIMIT"]);
export const OPERATIONS=Object.freeze(["TOPUP","DEBIT","TRANSFER","LOGIN","AUTH"]);
export const DECISIONS=Object.freeze(["BLOCKED","FLAGGED"]);
export const istDayStart=ms=>Math.floor((ms+IST)/DAY)*DAY-IST;
export const riskLookback=(now,policy)=>Math.min(istDayStart(now),now-policy.velocityMs);

// Only committed initiated ledger entries: incoming transfer credits do not count.
export function evaluateRisk({rows,now,operation,amountPaise,policy}){
 if(!["TOPUP","DEBIT","TRANSFER"].includes(operation)||!Number.isSafeInteger(amountPaise)||amountPaise<=0||!Number.isFinite(now))throw Error("Invalid risk input");
 let topup=0n,outgoing=0n,velocity=0;
 const day=istDayStart(now);
 for(const row of rows){
   const ms=Math.round(Number(row.created_epoch)*1000);
   if(!Number.isFinite(ms))throw Error("Invalid ledger timestamp");
   if(ms>now)throw Error("Ledger timestamp is ahead of database clock");
   const debit=row.direction==="DEBIT";
   const credit=row.direction==="CREDIT"&&row.source==="DEMO_TOPUP";
   if(!debit&&!credit)continue;
   const amount=BigInt(safeDbInteger(row.amount_paise));
   if(ms>=day){if(credit)topup+=amount;else outgoing+=amount;}
   if(ms>=now-policy.velocityMs)velocity++;
 }
 const reasons=[];let score=0,blocked=false;
 const limit=(code,hit)=>{if(hit){reasons.push(code);score+=70;blocked=true;}};
 limit("DAILY_TOPUP_LIMIT",operation==="TOPUP"&&topup+BigInt(amountPaise)>BigInt(policy.dailyTopup));
 limit("DAILY_OUTGOING_LIMIT",operation!=="TOPUP"&&outgoing+BigInt(amountPaise)>BigInt(policy.dailyOutgoing));
 limit("VELOCITY_LIMIT",velocity>=policy.velocityMax);
 if(amountPaise>=policy.largeAmount){reasons.push("LARGE_AMOUNT");score+=35;}
 if(velocity>=Math.max(1,Math.ceil(policy.velocityMax*0.6)-1)){reasons.push("RAPID_ACTIVITY");score+=25;}
 return {operation,decision:blocked?"BLOCKED":reasons.length?"FLAGGED":"ALLOW",score:Math.min(score,100),reasons,amountPaise};
}
export class RiskBlockedError extends Error {
 constructor(risk){super("Transaction blocked by a security limit. Please try again later.");this.statusCode=429;this.risk=risk;}
}
// Must run on the SAME transaction connection after wallet lock/idempotency
// checks and before any balance mutation. Locking read observes current rows.
export function createRiskGuard(policy){
 return async (db,{walletId,operation,amountPaise})=>{
   const [clock]=await db.execute("SELECT UNIX_TIMESTAMP(NOW(3)) AS now_epoch");
   const now=Math.round(Number(clock[0]?.now_epoch)*1000);
   if(!Number.isFinite(now))throw Error("Invalid security clock");
   const [rows]=await db.execute(`SELECT direction, source, amount_paise, UNIX_TIMESTAMP(created_at) AS created_epoch
     FROM wallet_transactions WHERE wallet_id = ? AND created_at >= FROM_UNIXTIME(?)
     AND (direction = 'DEBIT' OR (direction = 'CREDIT' AND source = 'DEMO_TOPUP')) FOR UPDATE`,
     [walletId,riskLookback(now,policy)/1000]);
   const risk=evaluateRisk({rows,now,operation,amountPaise,policy});
   if(risk.decision==="BLOCKED")throw new RiskBlockedError(risk);
   return risk;
 };
}

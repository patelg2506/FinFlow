import { createHmac,randomBytes } from "node:crypto";
const minute=60000;
// Single process only. Bounded entries and synchronous reservations prevent concurrent
// password checks from exceeding the remaining budget. Never store the plain email.
export function createLoginGate({maxFailures=5,windowMs=15*minute,lockMs=15*minute,maxEntries=10000,
 clock=Date.now,secret=randomBytes(32)}={}){
 const entries=new Map();let lastSweep=-Infinity;
 const opaque=email=>createHmac("sha256",secret).update(email.trim().toLowerCase()).digest("hex");
 function sweep(now){
  if(now-lastSweep<minute)return;
  lastSweep=now;
  for(const [key,e] of entries)if(!e.inflight&&now>=Math.max(e.until,e.lockedUntil))entries.delete(key);
 }
 function begin(email){
   const now=clock();sweep(now);const key=opaque(email);
   let e=entries.get(key);
   if(e && !e.inflight && now>=Math.max(e.until,e.lockedUntil)){entries.delete(key);e=null;}
   if(!e){
    if(entries.size>=maxEntries)return {allowed:false,retryAfter:60};
    e={failures:0,inflight:0,until:now+windowMs,lockedUntil:0};entries.set(key,e);
   }
   if(e.lockedUntil>now)return {allowed:false,retryAfter:Math.max(1,Math.ceil((e.lockedUntil-now)/1000))};
   // Expired observation window: don't reset while outstanding checks are active.
   if(now>=e.until && !e.inflight){e.failures=0;e.until=now+windowMs;e.lockedUntil=0;}
   if(e.failures+e.inflight>=maxFailures)return {allowed:false,retryAfter:e.inflight?5:Math.max(1,Math.ceil((e.until-now)/1000))};
   e.inflight++;let done=false;
   return {allowed:true,finish(outcome){
    if(done)return {locked:false};done=true;e.inflight--;
    const at=clock();
    if(outcome==="success"){e.failures=0;e.lockedUntil=0;e.until=at+windowMs;return {locked:false};}
    if(outcome!=="failure")return {locked:false};
    if(at>=e.until){e.failures=0;e.until=at+windowMs;}
    e.failures++;
    if(e.failures>=maxFailures&&e.lockedUntil<=at){e.lockedUntil=at+lockMs;return {locked:true};}
    return {locked:false};
   }};
 }
 return {begin,size:()=>entries.size};
}

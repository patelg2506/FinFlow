import "../config/env.js";
import { readRiskPolicy,createRiskGuard } from "./riskCore.js";
import { createLoginGate } from "./loginGate.js";
// Import env first, so dotenv has loaded. Keep configuration independent of envSchema stripping.
export const riskPolicy=readRiskPolicy(process.env);
export const checkWalletRisk=createRiskGuard(riskPolicy);
function integer(key,fallback,min,max){
 const raw=process.env[key];
 if(raw===undefined)return fallback;
 const n=/^\d+$/.test(raw)?Number(raw):NaN;
 if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("Invalid security setting: "+key);
 return n;
}
export const loginPolicy=Object.freeze({
 maxFailures:integer("SECURITY_LOGIN_MAX_FAILURES",5,1,50),
 windowMs:integer("SECURITY_LOGIN_WINDOW_MINUTES",15,1,120)*60000,
 lockMs:integer("SECURITY_LOGIN_LOCK_MINUTES",15,1,120)*60000,
});
export const loginGate=createLoginGate(loginPolicy);

import {rateLimit} from "express-rate-limit";
import {reportSecurityEvent} from "../security/securityEvents.js";
// Shared per-IP bucket across auth endpoints; default Express trust proxy=false.
export const authBurstLimiter=rateLimit({
 windowMs:60000,limit:30,standardHeaders:"draft-7",legacyHeaders:false,
 handler(req,res){
  // Log only the first over-limit request in a window to avoid alert amplification.
  if(req.rateLimit?.used===req.rateLimit?.limit+1)
    reportSecurityEvent(req,{operation:"AUTH",decision:"BLOCKED",score:60,reasons:["AUTH_RATE_LIMIT"]});
  res.status(429).json({success:false,message:"Too many authentication requests. Please try again later."});
 }
});
export const walletMutationLimiter=rateLimit({
 windowMs:60000,limit:20,standardHeaders:"draft-7",legacyHeaders:false,
 keyGenerator:req=>req.user.id,
 message:{success:false,message:"Too many wallet requests. Please try again later."}
});

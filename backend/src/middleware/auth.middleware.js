import {verifyToken} from "../utils/token.util.js";
import {lookupSession} from "../mfa/sessionService.js";
import {versionOf} from "../mfa/mfaCore.js";
export const authenticate=async(req,res,next)=>{
 try{
  const h=req.headers.authorization;
  if(typeof h!=="string"||!h.startsWith("Bearer ")||h.length>4103)return res.status(401).json({success:false,message:"Authentication required. Please log in."});
  const decoded=verifyToken(h.slice(7).trim(),"access"),user=await lookupSession(decoded);
  if(!user)return res.status(401).json({success:false,message:"Session unavailable. Please log in again."});
  req.user={id:String(user._id),email:user.email,name:user.name,role:user.role,mfaEnabled:Boolean(user.mfaEnabled),mfaVersion:versionOf(user),sessionId:decoded.sid};
  next();
 }catch(error){
  if(["TokenExpiredError","JsonWebTokenError","NotBeforeError"].includes(error.name))return res.status(401).json({success:false,message:"Invalid or expired access token."});
  next(error);
 }
};
export const authorizeRoles=(...roles)=>(req,res,next)=>{
 if(!req.user)return res.status(401).json({success:false,message:"Authentication required."});
 if(!roles.includes(req.user.role))return res.status(403).json({success:false,message:"You do not have permission to access this resource."});
 next();
};
export function requireAdminMfa(req,res,next){
 if(req.user?.role!=="ADMIN")return res.status(403).json({success:false,message:"Administrator access required."});
 if(!req.user.mfaEnabled)return res.status(403).json({success:false,code:"MFA_SETUP_REQUIRED",message:"Enable two-factor authentication in Security Settings to access admin features."});
 next();
}

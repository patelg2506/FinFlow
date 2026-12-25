import bcrypt from "bcryptjs";
import User from "../models/User.js";
import {registerSchema,loginSchema} from "../validations/auth.validation.js";
import {loginGate} from "../security/securityPolicy.js";
import {reportLoginLockout} from "../security/securityEvents.js";
import {setAuditActor,setAuditEffect} from "../audit/auditCore.js";
import {verifyToken,hashToken} from "../utils/token.util.js";
import {validClaims,versionFilter,matchesIdentity,opaque,hashOpaque,sessionFilter} from "../mfa/mfaCore.js";
import {prepareSession,writeSession,clearSessionCookie} from "../mfa/sessionService.js";
import {accountFilter} from "../mfa/mfaStore.js";
export const registerUser = async (req, res, next) => {
    try {
        // 1. Validate request body
        const validation = registerSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message,
                })),
            });
        }

        const { name, email, password } = validation.data;

        // 2. Check whether user already exists
        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists",
            });
        }

        // 3. Hash password
        const saltRounds = 12;
        const passwordHash = await bcrypt.hash(password, saltRounds);

        // 4. Create user
        const user = await User.create({
            name,
            email,
            passwordHash,
            role: "USER",
        });

        setAuditActor(req, user);
        setAuditEffect(req, { effect: "USER_CREATED", targetType: "USER", targetId: user._id });

        // 5. Return safe response
        return res.status(201).json({
            success: true,
            message: "Registration successful",
            data: {
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    createdAt: user.createdAt,
                },
            },
        });
    } catch (error) {
        // Handle duplicate email race condition
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists",
            });
        }

        next(error);
    }
};



// Approximate the same password hashing cost for unknown users.
const dummyPasswordHash=bcrypt.hashSync("FinFlow dummy account only!",12);
export async function loginUser(req,res,next){
 let attempt;
 try{
  const parsed=loginSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({success:false,message:"Validation failed"});
  const {email,password}=parsed.data;attempt=loginGate.begin(email);
  if(!attempt.allowed){res.set("Retry-After",String(attempt.retryAfter));return res.status(429).json({success:false,message:"Too many login attempts. Please try again later."});}
  const user=await User.findOne({email}).select("+passwordHash +mfaVersion").lean();
  const valid=await bcrypt.compare(password,user?.passwordHash??dummyPasswordHash);
  if(!user||!valid){if(attempt.finish("failure").locked)reportLoginLockout(req);return res.status(401).json({success:false,message:"Invalid email or password"});}
  setAuditActor(req,user);
  if(user.status!=="ACTIVE")return res.status(403).json({success:false,message:"Your account is unavailable"});
  const base={...accountFilter(user),passwordHash:user.passwordHash,role:user.role};
  attempt.finish("success");
  if(user.mfaEnabled){
   const challengeToken=opaque(),expiresAt=new Date(Date.now()+300000);
   const changed=await User.updateOne(base,{$set:{mfaLogin:{tokenHash:hashOpaque(challengeToken),expiresAt,attempts:0}}});
   if(changed.modifiedCount!==1)return res.status(409).json({success:false,message:"Account security changed. Sign in again."});
   clearSessionCookie(res);
   setAuditEffect(req,{effect:"MFA_CHALLENGE_ISSUED"});
   return res.status(202).json({success:true,message:"Two-factor verification required",data:{mfaRequired:true,challengeToken,expiresIn:300}});
  }
  const prepared=prepareSession(user);
  const changed=await User.updateOne(base,{$push:{refreshSessions:{$each:[prepared.session],$slice:-20}}});
  if(changed.modifiedCount!==1)return res.status(409).json({success:false,message:"Account security changed. Sign in again."});
  setAuditEffect(req,{effect:"AUTHENTICATED"});
  return writeSession(res,prepared);
 }catch(error){next(error);}finally{if(attempt?.allowed)attempt.finish("neutral");}
}

export async function refreshAccessToken(req,res,next){
 try{
  const token=req.cookies?.finflow_refresh;
  let decoded;
  try{if(!token)throw Error();decoded=verifyToken(token,"refresh");if(!validClaims(decoded,"refresh"))throw Error();}
  catch{clearSessionCookie(res);return res.status(401).json({success:false,message:"Please sign in again."});}
  const base=sessionFilter(decoded);
  const user=await User.findOne(base).select("+refreshSessions +mfaVersion").lean();
  if(!matchesIdentity(decoded,user)){clearSessionCookie(res);return res.status(401).json({success:false,message:"Session unavailable. Please log in again."});}
  const session=user.refreshSessions.find(s=>s.sessionId===decoded.sid);
  if(!session||session.expiresAt<=new Date()){clearSessionCookie(res);return res.status(401).json({success:false,message:"Session expired."});}
  const incoming=hashToken(token);
  if(session.tokenHash!==incoming){
   // Old refresh-token reuse: revoke this session, never another version/device.
   await User.updateOne(base,{$pull:{refreshSessions:{sessionId:decoded.sid}}});
   clearSessionCookie(res);return res.status(401).json({success:false,message:"Refresh token reuse detected. Please sign in again."});
  }
  const prepared=prepareSession(user,decoded.sid);
  const changed=await User.updateOne({...base,role:user.role,refreshSessions:{$elemMatch:{sessionId:decoded.sid,tokenHash:incoming,expiresAt:{$gt:new Date()}}}},
   {$set:{"refreshSessions.$.tokenHash":prepared.session.tokenHash,"refreshSessions.$.expiresAt":prepared.expiresAt}});
  if(changed.modifiedCount!==1){clearSessionCookie(res);return res.status(401).json({success:false,message:"Refresh session changed. Please sign in again."});}
  setAuditActor(req,user);setAuditEffect(req,{effect:"TOKEN_ROTATED"});
  return writeSession(res,prepared,{message:"Access token refreshed successfully",includeUser:false});
 }catch(error){next(error);}
}

export async function logoutUser(req,res,next){
 try{
  const token=req.cookies?.finflow_refresh;setAuditEffect(req,{effect:"NO_VERIFIED_SESSION"});
  if(token){
   let decoded;try{decoded=verifyToken(token,"refresh");}catch{}
   if(validClaims(decoded,"refresh")){
    const changed=await User.updateOne({_id:decoded.sub,...versionFilter(decoded.mv)},{$pull:{refreshSessions:{sessionId:decoded.sid,tokenHash:hashToken(token)}}});
    if(changed.modifiedCount===1){setAuditActor(req,{id:decoded.sub});setAuditEffect(req,{effect:"SESSION_REVOKED"});}
   }
  }
  clearSessionCookie(res);return res.json({success:true,message:"Logged out successfully"});
 }catch(error){next(error);}
}
export function getCurrentUser(req,res){
 res.json({success:true,user:{id:req.user.id,name:req.user.name,email:req.user.email,role:req.user.role,mfaEnabled:req.user.mfaEnabled}});
}

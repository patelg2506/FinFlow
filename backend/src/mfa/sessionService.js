import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {env} from "../config/env.js";
import {generateAccessToken,generateRefreshToken,generateSessionId,hashToken} from "../utils/token.util.js";
import {validClaims,sessionFilter,matchesIdentity,fail} from "./mfaCore.js";
export const PRIVATE_FIELDS="+mfaVersion +mfaSecret +mfaLastStep +mfaRecoveryHashes +mfaPending +mfaLogin +mfaTransaction";
export function userDto(user){return {id:String(user._id),name:user.name,email:user.email,role:user.role,mfaEnabled:Boolean(user.mfaEnabled)};}
export function prepareSession(user,sessionId=generateSessionId()){
 const accessToken=generateAccessToken(user,sessionId),refreshToken=generateRefreshToken(user,sessionId);
 const expiresAt=new Date(jwt.decode(refreshToken).exp*1000);
 return {accessToken,refreshToken,expiresAt,session:{sessionId,tokenHash:hashToken(refreshToken),expiresAt,createdAt:new Date()},user:userDto(user)};
}
export function sessionCookie(){return {httpOnly:true,secure:env.COOKIE_SECURE,sameSite:env.COOKIE_SAME_SITE,path:"/api/v1/auth"};}
export function clearSessionCookie(res){res.clearCookie("finflow_refresh",sessionCookie());}
export function writeSession(res,prepared,{message="Login successful",extra={},includeUser=true}={}){
 res.cookie("finflow_refresh",prepared.refreshToken,{...sessionCookie(),maxAge:Math.max(0,prepared.expiresAt.getTime()-Date.now())});
 return res.status(200).json({success:true,message,data:{accessToken:prepared.accessToken,tokenType:"Bearer",
  expiresIn:env.JWT_ACCESS_EXPIRES_IN,...(includeUser?{user:prepared.user}:{}),...extra}});
}
export async function lookupSession(claims,fields="name email role status mfaEnabled +mfaVersion"){
 if(!validClaims(claims,"access"))return null;
 const user=await User.findOne(sessionFilter(claims)).select(fields).lean().maxTimeMS(5000);
 return matchesIdentity(claims,user)?user:null;
}
export function claimsFromReq(req){
 const user=req.user;if(!user?.id||!user.sessionId)throw fail(401,"Authentication required");
 return {type:"access",sub:user.id,sid:user.sessionId,mv:user.mfaVersion,mfa:user.mfaEnabled};
}

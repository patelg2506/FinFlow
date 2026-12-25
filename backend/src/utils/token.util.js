import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import {env} from "../config/env.js";
import {versionOf} from "../mfa/mfaCore.js";
const claims=(user,sessionId,type)=>({sub:String(user._id),sid:sessionId,role:user.role,type,mv:versionOf(user),mfa:Boolean(user.mfaEnabled)});
const sign=(payload,key,expiresIn)=>jwt.sign(payload,key,{algorithm:"HS256",expiresIn,issuer:"finflow-api",audience:"finflow-client",jwtid:crypto.randomUUID()});
export const generateAccessToken=(user,sessionId)=>sign(claims(user,sessionId,"access"),env.JWT_ACCESS_SECRET,env.JWT_ACCESS_EXPIRES_IN);
export const generateRefreshToken=(user,sessionId)=>sign(claims(user,sessionId,"refresh"),env.JWT_REFRESH_SECRET,env.JWT_REFRESH_EXPIRES_IN);
export const hashToken=token=>crypto.createHash("sha256").update(token).digest("hex");
export const generateSessionId=()=>crypto.randomUUID();
export const verifyToken=(token,type)=>jwt.verify(token,type==="access"?env.JWT_ACCESS_SECRET:env.JWT_REFRESH_SECRET,
 {algorithms:["HS256"],issuer:"finflow-api",audience:"finflow-client"});

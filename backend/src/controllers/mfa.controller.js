import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import {randomBytes} from "node:crypto";
import User from "../models/User.js";
import {mysqlPool} from "../config/mysql.js";
import {env} from "../config/env.js";
import {setAuditActor,setAuditEffect} from "../audit/auditCore.js";
import {mfaCrypto} from "../mfa/mfaConfig.js";
import {OPAQUE,opaque,hashOpaque,base32,otpauthUri,matchTotp,fail,strict,passwordInput,codeInput,versionOf,transactionPayload,transactionBinding} from "../mfa/mfaCore.js";
import {prepareSession,writeSession,PRIVATE_FIELDS,claimsFromReq} from "../mfa/sessionService.js";
import {currentMfaAccount,reserveFactorAttempt,verifiedFactor,accountFilter,currentSessionFilter} from "../mfa/mfaStore.js";

const noMatch=()=>fail(403,"Verification expired or already used. Try again with a new code.");
const authChanged=()=>fail(409,"Account security changed. Sign in again.");
const validMethod=method=>["TOTP","RECOVERY"].includes(method);
const factorBody=(body,keys)=>{
 strict(body,keys);
 if(!validMethod(body.method)||typeof body.code!=="string"||body.code.length>40)throw fail(400,"Invalid verification method or code");
 if(body.method==="TOTP")codeInput(body.code);
};
const checked=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(error){next(error);}};
const success=(res,data,message)=>res.json({success:true,message,data});

export const status=checked(async(req,res)=>{
 const user=await currentMfaAccount(req);
 success(res,{enabled:Boolean(user.mfaEnabled),recoveryCodesRemaining:user.mfaEnabled?(user.mfaRecoveryHashes?.length??0):0});
});
export const start=checked(async(req,res)=>{
 strict(req.body,["password"]);const password=passwordInput(req.body.password);
 const user=await currentMfaAccount(req,{password:true});
 if(user.mfaEnabled)throw fail(409,"Two-factor authentication already enabled");
 await reserveFactorAttempt(user);
 if(!await bcrypt.compare(password,user.passwordHash))throw fail(403,"Invalid password");
 const secret=randomBytes(20),nonce=opaque(),expiresAt=new Date(Date.now()+600000),sessionId=req.user.sessionId;
 const sealed=mfaCrypto.seal(secret,String(user._id));
 // QR generated locally, never sent to a third party QR service.
 const qrDataUrl=await QRCode.toDataURL(otpauthUri(secret,user.email),{width:240,margin:2,errorCorrectionLevel:"M"});
 const changed=await User.updateOne({...currentSessionFilter(req),passwordHash:user.passwordHash,mfaEnabled:{$ne:true}},
  {$set:{mfaPending:{sealed,nonce,expiresAt,sessionId}}});
 if(changed.modifiedCount!==1)throw authChanged();
 setAuditEffect(req,{effect:"MFA_SETUP_STARTED"});
 success(res,{setupId:nonce,manualKey:base32(secret),qrDataUrl,expiresAt:expiresAt.toISOString()},"Scan QR and confirm with an authenticator code");
});
export const confirm=checked(async(req,res)=>{
 strict(req.body,["setupId","code"]);
 const {setupId}=req.body,code=codeInput(req.body.code);
 if(typeof setupId!=="string"||!OPAQUE.test(setupId))throw fail(400,"Invalid setup");
 const user=await currentMfaAccount(req);
 const pending=user.mfaPending;
 if(user.mfaEnabled||!pending||pending.nonce!==setupId||pending.expiresAt<=new Date()||pending.sessionId!==req.user.sessionId)throw noMatch();
 await reserveFactorAttempt(user);
 const step=matchTotp(mfaCrypto.open(pending.sealed,String(user._id)),code);
 if(step===null)throw fail(403,"Invalid authenticator code.");
 const {codes,hashes}=mfaCrypto.recoveryCodes(String(user._id));
 const version=versionOf(user)+1,prepared=prepareSession({...user,mfaVersion:version,mfaEnabled:true});
 // One atomic account update: enrollment, token-version change, and replacement session.
 const changed=await User.updateOne({...currentSessionFilter(req),mfaEnabled:{$ne:true},"mfaPending.nonce":setupId,
  "mfaPending.sessionId":req.user.sessionId,"mfaPending.expiresAt":{$gt:new Date()}},
  {$set:{mfaEnabled:true,mfaVersion:version,mfaSecret:pending.sealed,mfaLastStep:step,mfaRecoveryHashes:hashes,refreshSessions:[prepared.session]},
   $unset:{mfaPending:1,mfaLogin:1,mfaTransaction:1}});
 if(changed.modifiedCount!==1)throw authChanged();
 setAuditEffect(req,{effect:"MFA_ENABLED"});
 // Recovery codes are returned only once, never persisted as plaintext.
 writeSession(res,prepared,{message:"Two-factor authentication enabled",extra:{recoveryCodes:codes}});
});
export const verifyLogin=checked(async(req,res)=>{
 factorBody(req.body,["challengeToken","method","code"]);
 const {challengeToken,method,code}=req.body;
 if(typeof challengeToken!=="string"||!OPAQUE.test(challengeToken))throw fail(400,"Invalid login challenge");
 const tokenHash=hashOpaque(challengeToken),challengeFilter={status:"ACTIVE",mfaEnabled:true,"mfaLogin.tokenHash":tokenHash,
  "mfaLogin.expiresAt":{$gt:new Date()},"mfaLogin.attempts":{$lt:5}};
 // Reserve a challenge attempt atomically, even if parallel requests arrive.
 const user=await User.findOneAndUpdate(challengeFilter,{$inc:{"mfaLogin.attempts":1}},{new:true})
  .select("name email role status mfaEnabled "+PRIVATE_FIELDS).lean();
 if(!user)throw fail(403,"Login challenge expired or exhausted. Sign in again.");
 setAuditActor(req,user);
 await reserveFactorAttempt(user);
 const factor=verifiedFactor(user,code,method),prepared=prepareSession(user);
 const filter={...accountFilter(user),role:user.role,mfaEnabled:true,"mfaLogin.tokenHash":tokenHash,
  "mfaLogin.expiresAt":{$gt:new Date()},...factor.filter};
 const update={$unset:{mfaLogin:1},$push:{refreshSessions:{$each:[prepared.session],$slice:-20}}};
 if(Object.keys(factor.set).length)update.$set=factor.set;
 if(Object.keys(factor.pull).length)update.$pull=factor.pull;
 const changed=await User.updateOne(filter,update);
 if(changed.modifiedCount!==1)throw noMatch();
 setAuditActor(req,user);setAuditEffect(req,{effect:"AUTHENTICATED"});
 writeSession(res,prepared);
});
export const disable=checked(async(req,res)=>{
 factorBody(req.body,["password","method","code"]);
 const password=passwordInput(req.body.password),user=await currentMfaAccount(req,{password:true});
 if(!user.mfaEnabled)throw fail(409,"Two-factor authentication is not enabled");
 await reserveFactorAttempt(user);
 if(!await bcrypt.compare(password,user.passwordHash))throw fail(403,"Invalid password");
 const factor=verifiedFactor(user,req.body.code,req.body.method),version=versionOf(user)+1,
  prepared=prepareSession({...user,mfaVersion:version,mfaEnabled:false});
 const changed=await User.updateOne({...currentSessionFilter(req),passwordHash:user.passwordHash,mfaEnabled:true,...factor.filter},
  {$set:{mfaEnabled:false,mfaVersion:version,mfaLastStep:-1,mfaRecoveryHashes:[],refreshSessions:[prepared.session]},
   $unset:{mfaSecret:1,mfaPending:1,mfaLogin:1,mfaTransaction:1}});
 if(changed.modifiedCount!==1)throw noMatch();
 setAuditEffect(req,{effect:"MFA_DISABLED"});
 writeSession(res,prepared,{message:"Two-factor authentication disabled"});
});
export const authorizeTransaction=checked(async(req,res)=>{
 if(!["development","test"].includes(env.NODE_ENV))throw fail(403,"Simulated transactions are disabled in this environment");
 strict(req.body,["operation","amount","idempotencyKey","beneficiaryId","code"]);
 const {operation,amount,idempotencyKey,beneficiaryId}=req.body,code=codeInput(req.body.code);
 const payload=transactionPayload({operation,amount,key:idempotencyKey,beneficiaryId}),user=await currentMfaAccount(req);
 if(!user.mfaEnabled)throw fail(403,"Enable two-factor authentication in Security Settings before making transactions.");
 if(operation==="TRANSFER"){
  const [rows]=await mysqlPool.execute("SELECT id FROM beneficiaries WHERE owner_user_id = ? AND id = ? LIMIT 1",[req.user.id,payload.beneficiaryId]);
  // Allow authorization of exact previously committed transfer as well if beneficiary was removed.
  if(!rows.length){
   const [prior]=await mysqlPool.execute("SELECT reference FROM wallet_transfers WHERE sender_user_id=? AND idempotency_key=? AND beneficiary_id=? AND amount_paise=? LIMIT 1",
    [req.user.id,payload.key,payload.beneficiaryId,payload.amountPaise]);
   if(!prior.length)throw fail(404,"Beneficiary not found");
  }
 }
 await reserveFactorAttempt(user);
 const factor=verifiedFactor(user,code),grant=opaque(),expiresAt=new Date(Date.now()+120000);
 const changed=await User.updateOne({...currentSessionFilter(req),mfaEnabled:true,...factor.filter},
  {$set:{...factor.set,mfaTransaction:{tokenHash:hashOpaque(grant),binding:transactionBinding(payload),sessionId:req.user.sessionId,expiresAt}}});
 if(changed.modifiedCount!==1)throw noMatch();
 setAuditEffect(req,{effect:"TRANSACTION_AUTHORIZED"});
 success(res,{authorizationToken:grant,expiresAt:expiresAt.toISOString()},"Transaction authorized for this request only");
});

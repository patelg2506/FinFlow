import {useEffect,useRef,useState} from "react";
import {useSelector,useDispatch} from "react-redux";
import {Link} from "react-router-dom";
import {ShieldCheck,ShieldAlert,ScanLine,KeyRound,LockKeyhole,Copy,CheckCircle,Smartphone} from "lucide-react";
import {setAuth} from "../auth/authSlice";
import {invalidatePendingRefresh} from "../../services/apiClient";
import {fetchMfaStatus,startMfa,confirmMfa,disableMfa} from "./mfaService";
import {validTotp,validateFactor,mfaError} from "./mfaUiCore";
import "./mfa.css";
function Field({label,children}){return <label className="fmfa-field"><span>{label}</span>{children}</label>;}
function Settings({user}){
 const dispatch=useDispatch(),lock=useRef(false),alive=useRef(true);
 const [status,setStatus]=useState(null),[setup,setSetup]=useState(null),[codes,setCodes]=useState(null),[disable,setDisable]=useState(false);
 const [password,setPassword]=useState(""),[code,setCode]=useState(""),[method,setMethod]=useState("TOTP"),[error,setError]=useState(""),[busy,setBusy]=useState(false),[reload,setReload]=useState(0),[copied,setCopied]=useState(false),[saved,setSaved]=useState(false);
 useEffect(()=>{alive.current=true;const controller=new AbortController();
  fetchMfaStatus(controller.signal).then(data=>{if(!controller.signal.aborted)setStatus(data);}).catch(err=>{if(!controller.signal.aborted)setError(mfaError(err));});
  return()=>{alive.current=false;controller.abort();};
 },[reload]);
 async function action(type,e){
  e.preventDefault();if(lock.current)return;
  lock.current=true;setBusy(true);setError("");setCopied(false);
  const pw=password,otp=code;setPassword("");setCode("");
  try{
   if(type==="start"){
    const result=await startMfa(pw);if(alive.current)setSetup(result);
   }else{
    // Replace the local session immediately on a successful atomic factor change.
    invalidatePendingRefresh();
    const result=type==="confirm"?await confirmMfa(setup.setupId,otp):await disableMfa(pw,method,otp);
    if(!alive.current)return;
    if(!result?.accessToken||!result?.user)throw Error("Session update not received. Sign in again.");
    invalidatePendingRefresh();dispatch(setAuth({accessToken:result.accessToken,user:result.user}));
    setStatus({enabled:result.user.mfaEnabled,recoveryCodesRemaining:result.recoveryCodes?.length??0});
    setSetup(null);setDisable(false);setSaved(false);setCodes(result.recoveryCodes??null);
   }
  }catch(err){if(alive.current)setError(mfaError(err));}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 const enabled=status?.enabled??user.mfaEnabled;
 async function copy(value){try{await navigator.clipboard.writeText(value);if(alive.current)setCopied(true);}catch{if(alive.current)setError("Copy unavailable. Select the text to copy manually.");}}
 return <main className="fmfa-settings">
  <header className="fmfa-header"><span className="fmfa-header-icon"><ShieldCheck size={28}/></span><div><h1>Security settings</h1><p>Protect your FinFlow account and authorize wallet activity.</p></div></header>
  <div className="fmfa-summary"><div><ShieldCheck size={21}/><span>Two-factor authentication</span><strong className={status===null?"fmfa-state":enabled?"fmfa-state good":"fmfa-state warning"}>{status===null?"Checking…":enabled?"Enabled":"Not enabled"}</strong></div><div><KeyRound size={21}/><span>Recovery codes available</span><strong>{status?.recoveryCodesRemaining??"—"}</strong></div><div><LockKeyhole size={21}/><span>Transaction authorization</span><strong>Required</strong></div></div>
  <div className="fmfa-layout"><section className="fmfa-card">
   {error&&<p className="fmfa-error" role="alert">{error}</p>}
   {status===null?<><h2>Account protection</h2><p>Loading your security status…</p>{error&&<button className="fmfa-btn" onClick={()=>{setError("");setReload(x=>x+1);}}>Retry</button>}</>
    :codes?<><span className="fmfa-header-icon"><CheckCircle size={24}/></span><h2>Save your recovery codes</h2><p>Each code works only once. Store these somewhere private; they will not be shown again.</p>
     <div className="fmfa-recovery">{codes.map((v,i)=><code key={i}>{v}</code>)}</div>
     <button className="fmfa-btn" type="button" onClick={()=>copy(codes.join("\n"))}><Copy size={16}/>{copied?"Copied":"Copy recovery codes"}</button>
     <label className="fmfa-check"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/> I have saved my recovery codes securely.</label>
     <button className="fmfa-btn primary fmfa-full" disabled={!saved} onClick={()=>{setCodes(null);setCopied(false);}}>Done</button></>
    :setup?<><div className="fmfa-step">Step 2 of 2</div><h2>Scan your QR code</h2><p>Open your authenticator app and add a new account. You can scan the QR code or enter the setup key manually.</p>
     <div className="fmfa-qr"><img src={setup.qrDataUrl} alt="Authenticator app enrollment QR code" width={240} height={240}/></div>
     <Field label="Manual setup key"><div className="fmfa-key"><code>{setup.manualKey}</code><button type="button" className="fmfa-btn" onClick={()=>copy(setup.manualKey)} disabled={busy}>{copied?"Copied":"Copy"}</button></div></Field>
     <form className="fmfa-form" onSubmit={e=>action("confirm",e)}><Field label="Authenticator code"><input type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="000000" required disabled={busy}/></Field>
     <p className="fmfa-muted">Setup expires after 10 minutes. Never share the QR code or setup key.</p>
     <button type="submit" className="fmfa-btn primary fmfa-full" disabled={busy||!validTotp(code)}>{busy?"Verifying…":"Enable two-factor authentication"}</button></form>
     <button type="button" className="fmfa-btn fmfa-full" disabled={busy} onClick={()=>{setSetup(null);setCode("");setError("");setCopied(false);}}>Start over</button></>
    :enabled&&!disable?<><span className="fmfa-header-icon"><ShieldCheck size={25}/></span><h2>Your account is protected</h2><p>Use an authenticator code when you sign in and when you authorize a wallet transaction. Wait for a new code if you've just used one.</p>
     <div className="fmfa-callout"><KeyRound size={18}/><span>{status.recoveryCodesRemaining} recovery codes remaining. Recovery codes can sign in or disable 2FA, but cannot authorize transactions.</span></div>
     <button className="fmfa-btn danger" onClick={()=>{setDisable(true);setError("");}}>Disable two-factor authentication</button>
     <Link className="fmfa-btn" to={user.role==="ADMIN"?"/admin":"/dashboard"}>Back to dashboard</Link></>
    :enabled&&disable?<><h2>Disable two-factor authentication</h2><p>Confirm your password and an unused verification code. Other sessions will be revoked, and transaction authorization and administrative access will be unavailable until you re-enroll.</p>
     <form className="fmfa-form" onSubmit={e=>action("disable",e)}>
      <Field label="Current password"><input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></Field>
      <div className="fmfa-methods"><button type="button" className={method==="TOTP"?"active":""} onClick={()=>{setMethod("TOTP");setCode("");}} disabled={busy}>Authenticator</button><button type="button" className={method==="RECOVERY"?"active":""} onClick={()=>{setMethod("RECOVERY");setCode("");}} disabled={busy}>Recovery code</button></div>
      <Field label={method==="TOTP"?"Authenticator code":"Recovery code"}><input type="password" inputMode={method==="TOTP"?"numeric":"text"} autoComplete="one-time-code" maxLength={method==="TOTP"?6:40} required value={code} onChange={e=>setCode(method==="TOTP"?e.target.value.replace(/\D/g,"").slice(0,6):e.target.value)} disabled={busy}/></Field><button className="fmfa-btn danger" type="submit" disabled={busy||!password||!validateFactor(method,code)}>Disable 2FA</button><button className="fmfa-btn" type="button" disabled={busy} onClick={()=>{setDisable(false);setPassword("");setCode("");setError("");}}>Cancel</button></form></>
    :<><div className="fmfa-step">Step 1 of 2</div><h2>Set up two-factor authentication</h2><p>Enter your current password to generate a private authenticator setup key.</p>
     <form className="fmfa-form" onSubmit={e=>action("start",e)}><Field label="Current password"><input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy} placeholder="Enter your password"/></Field>
     <button type="submit" className="fmfa-btn primary fmfa-full" disabled={busy||!password}><ScanLine size={17}/>{busy?"Preparing…":"Generate setup QR code"}</button></form></>}
  </section>
  <aside className="fmfa-card fmfa-side"><h2>How it works</h2>
   <div><Smartphone size={21}/><span><strong>Authenticator app</strong><small>Use any compatible TOTP authenticator. Codes change every 30 seconds.</small></span></div>
   <div><KeyRound size={21}/><span><strong>Recovery codes</strong><small>Keep them offline. Do not share or store them in screenshots sent to others.</small></span></div>
   <div><ShieldAlert size={21}/><span><strong>Authorize transactions</strong><small>Review the recipient and amount. A unique authorization is required for each simulated transaction.</small></span></div>
  </aside></div>
 </main>;
}
export default function SecuritySettingsPage(){
 const user=useSelector(s=>s.auth.user);return user?.id?<Settings key={user.id} user={user}/>:null;
}

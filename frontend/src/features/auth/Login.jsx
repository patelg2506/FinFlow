import {useEffect,useRef,useState} from "react";
import {Link,useNavigate} from "react-router-dom";
import {useDispatch} from "react-redux";
import {ShieldCheck,ArrowLeft,LockKeyhole} from "lucide-react";
import AuthLayout from "./AuthLayout";
import {setAuth} from "./authSlice";
import {loginUser} from "./authService";
import {verifyMfaLogin} from "../mfa/mfaService";
import {loginDestination,validateFactor,mfaError} from "../mfa/mfaUiCore";
import {invalidatePendingRefresh} from "../../services/apiClient";
import "../mfa/mfa.css";
function Login(){
 const dispatch=useDispatch(),navigate=useNavigate(),alive=useRef(true),lock=useRef(false);
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[show,setShow]=useState(false);
 const [challenge,setChallenge]=useState(null),[method,setMethod]=useState("TOTP"),[code,setCode]=useState("");
 const [error,setError]=useState(""),[loading,setLoading]=useState(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 function complete(data){
  if(!data?.accessToken||!data?.user?.role)throw Error("Invalid login response");
  invalidatePendingRefresh();dispatch(setAuth({user:data.user,accessToken:data.accessToken}));
  navigate(loginDestination(data.user),{replace:true});
 }
 async function submit(e){
  e.preventDefault();if(lock.current)return;
  if(challenge&&!validateFactor(method,code)){setError("Enter a valid verification code.");return;}
  lock.current=true;setLoading(true);setError("");
  const currentCode=code,currentPassword=password;
  if(challenge)setCode("");else setPassword("");
  try{
   const result=challenge?await verifyMfaLogin(challenge,method,currentCode):await loginUser({email:email.trim(),password:currentPassword});
   if(!alive.current)return;
   if(!challenge&&result.mfaRequired===true&&result.challengeToken){
    setChallenge(result.challengeToken);setMethod("TOTP");setShow(false);return;
   }
   complete(result);
  }catch(err){if(alive.current)setError(mfaError(err));}
  finally{lock.current=false;if(alive.current)setLoading(false);}
 }
 function back(){if(lock.current)return;setChallenge(null);setCode("");setError("");setMethod("TOTP");}
 return <AuthLayout page="login">
  <div className="auth-heading">
   {challenge&&<span className="fmfa-login-icon"><ShieldCheck size={28}/></span>}
   <h2>{challenge?"Verify your identity":"Sign in to FinFlow"}</h2>
   <p>{challenge?"Enter the code from your authenticator app or use a saved recovery code.":"Enter your account details to continue."}</p>
  </div>
  {error&&<div className="auth-alert" role="alert">{error}</div>}
  <form className="auth-form" onSubmit={submit}>
   {challenge?<><div className="fmfa-methods"><button type="button" className={method==="TOTP"?"active":""} disabled={loading} onClick={()=>{setMethod("TOTP");setCode("");setError("");}}>Authenticator</button><button type="button" className={method==="RECOVERY"?"active":""} disabled={loading} onClick={()=>{setMethod("RECOVERY");setCode("");setError("");}}>Recovery code</button></div>
    <div className="form-group"><label htmlFor="mfa-login-code">{method==="TOTP"?"Six-digit code":"Recovery code"}</label><input id="mfa-login-code" type="password" inputMode={method==="TOTP"?"numeric":"text"} autoComplete="one-time-code" value={code} onChange={e=>setCode(method==="TOTP"?e.target.value.replace(/[^0-9]/g,"").slice(0,6):e.target.value)} maxLength={method==="TOTP"?6:40} placeholder={method==="TOTP"?"000000":"Your saved recovery code"} disabled={loading} required autoFocus/></div>
    <p className="fmfa-muted">The login challenge expires after five minutes. If a code was already used, wait for the next one.</p>
   </>:<>
    <div className="form-group"><label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" disabled={loading}/></div>
    <div className="form-group"><label htmlFor="password">Password</label><div className="password-field"><input id="password" type={show?"text":"password"} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} disabled={loading} placeholder="Enter your password"/><button type="button" className="password-toggle" onClick={()=>setShow(v=>!v)} disabled={loading}>{show?"Hide":"Show"}</button></div></div>
   </>}
   <button type="submit" className="fmfa-btn primary fmfa-full" disabled={loading||(challenge&&!validateFactor(method,code))}><LockKeyhole size={17}/>{loading?"Verifying…":challenge?"Verify and sign in":"Sign in"}</button>
   {challenge?<button type="button" className="fmfa-btn" disabled={loading} onClick={back}><ArrowLeft size={16}/> Back to sign in</button>:<p className="fmfa-muted">New to FinFlow? <Link to="/register">Create an account</Link></p>}
  </form>
 </AuthLayout>;
}
export default Login;

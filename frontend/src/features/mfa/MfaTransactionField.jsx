import {useSelector} from "react-redux";
import {Link} from "react-router-dom";
import {ShieldCheck} from "lucide-react";
import "./mfa.css";
export default function MfaTransactionField({code,onChange,disabled}){
 const enabled=useSelector(s=>Boolean(s.auth.user?.mfaEnabled));
 if(!enabled)return <div className="fmfa-callout"><ShieldCheck size={19}/><span>Enable two-factor authentication before making a transaction. <Link to="/settings/security">Open security settings</Link>.</span></div>;
 return <div className="fmfa-tx-field"><label><span><ShieldCheck size={16}/> Authenticator code</span><input type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={code} onChange={e=>onChange(e.target.value.replace(/[^0-9]/g,"").slice(0,6))} placeholder="6-digit code" disabled={disabled} aria-label="Six-digit authenticator code"/></label><small>Use a fresh code for this transaction. Codes cannot be reused.</small></div>;
}

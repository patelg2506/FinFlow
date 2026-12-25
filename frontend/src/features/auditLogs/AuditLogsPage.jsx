import { useEffect,useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ShieldCheck,CalendarDays,RefreshCw,Search,ChevronLeft,ChevronRight,LogIn,LogOut,ArrowLeftRight,UserRound,FileText,Activity,ChevronDown } from "lucide-react";
import { actions,outcomes,effects,presetRange,todayIST,validateAuditDraft,auditParams,auditTime,actionLabel } from "./auditCore";
import { getAuditLogs } from "./auditService";
import "./auditLogs.css";

const initial=()=>{const {from,to}=presetRange(30);return {from,to,action:"",outcome:"",searchBy:"requestId",search:""};};
function eventIcon(action){
 if(action==="LOGIN"||action==="REFRESH")return LogIn;
 if(action==="LOGOUT")return LogOut;
 if(["TRANSFER","WALLET_CREDIT","WALLET_DEBIT"].includes(action))return ArrowLeftRight;
 if(action.includes("EXPORT")||action.includes("STATEMENT"))return FileText;
 if(action.startsWith("ADMIN"))return ShieldCheck;
 return UserRound;
}
function Field({label,value}){return <div className="ffa-field"><dt>{label}</dt><dd>{value??"—"}</dd></div>;}
function EventRow({item}){
 const Icon=eventIcon(item.action);
 return <details className="ffa-event">
  <summary>
   <div className="ffa-event-main"><span className={`ffa-symbol ${item.outcome.toLowerCase()}`}><Icon size={20}/></span><div><strong>{actionLabel(item.action)}</strong><small>{item.method} {item.route}</small></div></div>
   <div className="ffa-actor"><strong>{item.actorRole??(item.actorId?"Verified actor":"Unverified")}</strong><small>{item.actorId?`…${item.actorId.slice(-8)}`:"No verified account"}</small></div>
   <div className="ffa-time"><span>{auditTime(item.occurredAt)}</span><small>IST · {item.durationMs} ms</small></div>
   <div className="ffa-result"><span className={`ffa-badge ${item.outcome.toLowerCase()}`}>{outcomes[item.outcome]??item.outcome}</span><small>{item.httpStatus??"No response"}</small></div>
   <ChevronDown className="ffa-chevron" size={18}/>
  </summary>
  <dl className="ffa-details">
   <Field label="Request ID" value={item.requestId}/><Field label="Correlation ID" value={item.correlationId}/>
   <Field label="Actor ID" value={item.actorId}/><Field label="Actor role" value={item.actorRole}/>
   <Field label="Confirmed effect" value={effects[item.effect]??item.effect}/><Field label="New value" value={item.change}/>
   <Field label="Target type" value={item.targetType}/><Field label="Target reference" value={item.targetId}/>
   <Field label="Masked peer network" value={item.ipPrefix}/><Field label="Client family (unverified)" value={item.browser}/>
  </dl>
 </details>;
}
function Screen(){
 const [draft,setDraft]=useState(initial);
 const [applied,setApplied]=useState(draft);
 const [cursors,setCursors]=useState([null]);
 const [revision,setRevision]=useState(0);
 const [result,setResult]=useState(null);
 const [filterError,setFilterError]=useState("");
 const cursor=cursors.at(-1);
 const key=JSON.stringify([applied,cursor,revision]);
 const current=result?.key===key?result:null,data=current?.data;
 const loading=!current,error=current?.error;
 useEffect(()=>{
  const c=new AbortController();
  getAuditLogs(auditParams(applied,cursor),c.signal).then(value=>{if(!c.signal.aborted)setResult({key,data:value});})
   .catch(err=>{if(!c.signal.aborted)setResult({key,error:err.response?.data?.message||"Unable to load audit records. Try again."});});
  return ()=>c.abort();
 },[applied,cursor,key]);
 const field=(name,value)=>{setDraft(d=>({...d,[name]:value}));setFilterError("");};
 function apply(event){
  event.preventDefault();const message=validateAuditDraft(draft);
  if(message)return setFilterError(message);
  setApplied({...draft});setCursors([null]);setRevision(v=>v+1);setFilterError("");
 }
 function choose(days){
  const {from,to}=presetRange(days);
  setDraft(d=>({...d,from,to}));setFilterError("");
 }
 const refresh=()=>{setCursors([null]);setRevision(v=>v+1);};
 const reset=()=>{const value=initial();setDraft(value);setApplied(value);setCursors([null]);setFilterError("");setRevision(v=>v+1);};
 return <main className="ffa-page">
  <header className="ffa-header"><div className="ffa-title"><span className="ffa-title-icon"><ShieldCheck size={26}/></span><div><h1>Audit trail</h1><p>Authentication, wallet operations and administrative activity</p></div></div>
   <div className="ffa-actions"><Link className="ffa-btn" to="/admin/reports"><Activity size={17}/> Admin reports</Link><button className="ffa-btn primary" disabled={loading} type="button" onClick={refresh}><RefreshCw size={17}/> Refresh newest</button></div></header>
  <form className="ffa-card ffa-filter" onSubmit={apply}>
   <div className="ffa-filter-head"><h2><CalendarDays size={18}/> Activity filters</h2>
    <div className="ffa-presets">{[[7,"7 days"],[30,"30 days"],[90,"90 days"]].map(([days,label])=><button className="ffa-btn small" key={days} type="button" onClick={()=>choose(days)}>{label}</button>)}</div></div>
   <div className="ffa-filters">
    <label>From<input type="date" required min="2000-01-01" max={todayIST()} value={draft.from} onChange={e=>field("from",e.target.value)}/></label>
    <label>To<input type="date" required min="2000-01-01" max={todayIST()} value={draft.to} onChange={e=>field("to",e.target.value)}/></label>
    <label>Action<select value={draft.action} onChange={e=>field("action",e.target.value)}><option value="">All actions</option>{Object.entries(actions).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Outcome<select value={draft.outcome} onChange={e=>field("outcome",e.target.value)}><option value="">All outcomes</option>{Object.entries(outcomes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Search by<select value={draft.searchBy} onChange={e=>{setDraft(d=>({...d,searchBy:e.target.value,search:""}));setFilterError("");}}><option value="requestId">Request ID</option><option value="correlationId">Correlation ID</option><option value="actorId">Actor ID</option></select></label>
    <label className="ffa-id-filter">Identifier<input type="search" value={draft.search} maxLength={36} placeholder="Exact identifier" onChange={e=>field("search",e.target.value)}/></label>
    <div className="ffa-actions"><button className="ffa-btn primary" type="submit"><Search size={16}/> Apply filters</button><button className="ffa-btn" type="button" onClick={reset}>Clear</button></div>
   </div>
   {filterError&&<p className="ffa-error" role="alert">{filterError}</p>}
  </form>
  <section className="ffa-card ffa-history" aria-busy={loading}>
   <div className="ffa-list-head"><div><h2>Activity records</h2><p>{applied.from} to {applied.to} · IST · newest first</p></div><span>{data?data.items.length+" records on this page":"—"}</span></div>
   <div className="ffa-column-head"><span>Event</span><span>Actor</span><span>Time</span><span>Outcome</span><span/></div>
   {loading?<div className="ffa-empty">Loading activity…</div>:error?<div className="ffa-error" role="alert">{error} <button type="button" onClick={()=>setRevision(v=>v+1)}>Retry</button></div>:data?.items.length?data.items.map(item=><EventRow key={item.id} item={item}/>):<div className="ffa-empty"><Activity size={28}/><strong>No matching events</strong><span>Try another date range or filter.</span></div>}
   <footer className="ffa-pagination"><span>Page {cursors.length} · Expand an event to view its identifiers.</span><div>
    <button type="button" className="ffa-btn" aria-label="Previous page" disabled={loading||cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))}><ChevronLeft size={17}/> Newer</button>
    <button type="button" className="ffa-btn" aria-label="Next older page" disabled={loading||!data?.pagination?.hasNextPage} onClick={()=>setCursors(v=>[...v,data.pagination.nextCursor])}>Older <ChevronRight size={17}/></button></div></footer>
  </section>
  <p className="ffa-note">Success describes a completed HTTP response; confirmed effects are recorded separately. An aborted request may still have committed. The wallet ledger is authoritative. Audit entries may arrive shortly after requests. Reading the audit log is itself audited.</p>
 </main>;
}
export default function AuditLogsPage(){
 const {user,isAuthenticated}=useSelector(s=>s.auth);
 if(!isAuthenticated||user?.role!=="ADMIN"||!user.id)return null;
 return <Screen key={user.id}/>;
}

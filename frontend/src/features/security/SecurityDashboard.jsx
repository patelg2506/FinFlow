import {useEffect,useState,useRef,useCallback} from "react";
import {useSelector} from "react-redux";
import {Link} from "react-router-dom";
import {io} from "socket.io-client";
import {ShieldAlert,ShieldCheck,Activity,AlertTriangle,RefreshCw,ChevronDown,ChevronLeft,ChevronRight,Filter,Clock,Radio,ClipboardList} from "lucide-react";
import {resolveSocketOrigin} from "../notifications/notificationCore";
import {operations,decisions,reasons,presetRange,todayIST,validateSecurityFilters,securityParams,pageStats,money,time} from "./securityCore";
import {fetchSecurityEvents} from "./securityService";
import "./security.css";
const initial=()=>{const {from,to}=presetRange(7);return {from,to,operation:"",decision:""};};
function Metric({Icon,label,value,tone}){return <div className={"ffs-metric "+tone}><span className="ffs-metric-icon"><Icon size={22}/></span><div><p>{label}</p><strong>{value}</strong></div></div>;}
function Field({label,value}){return <div><dt>{label}</dt><dd>{value??"—"}</dd></div>;}
function SecurityEvent({item}){
 const blocked=item.decision==="BLOCKED";const Icon=blocked?ShieldAlert:AlertTriangle;
 return <details className="ffs-event"><summary>
  <div className="ffs-event-main"><span className={"ffs-event-icon "+(blocked?"blocked":"flagged")}><Icon size={20}/></span><div><strong>{operations[item.operation]??item.operation}</strong><small>{item.reasons.map(r=>reasons[r]??r).join(" · ")}</small></div></div>
  <div className="ffs-score"><strong>{item.score}<small>/100</small></strong><div className="ffs-track"><span style={{width:item.score+"%",background:blocked?"#b42318":"#b7791f"}}/></div></div>
  <div className="ffs-amount">{money(item.amountPaise)}</div>
  <div className="ffs-time">{time(item.occurredAt)}<small>IST</small></div>
  <div className="ffs-decision"><span className={"ffs-pill "+(blocked?"blocked":"flagged")}>{decisions[item.decision]??item.decision}</span></div>
  <ChevronDown size={18} className="ffs-chevron"/>
 </summary><dl className="ffs-detail-grid">
  <Field label="Actor ID" value={item.actorId??"Unverified / not applicable"}/>
  <Field label="Request ID" value={item.requestId}/>
  <Field label="Committed ledger or transfer reference" value={item.reference}/>
  <Field label="Rule codes" value={item.reasons.join(", ")}/>
 </dl></details>;
}
function Screen({token}){
 const [draft,setDraft]=useState(initial),[filters,setFilters]=useState(draft);
 const [cursors,setCursors]=useState([null]),[revision,setRevision]=useState(0),[result,setResult]=useState(null);
 const [validation,setValidation]=useState(""),[connected,setConnected]=useState(false),[newActivity,setNewActivity]=useState(false);
 const cursor=cursors.at(-1),newest=cursors.length===1;
 const newestRef=useRef(newest);newestRef.current=newest;
 const refresh=useCallback(()=>{setCursors([null]);setNewActivity(false);setRevision(v=>v+1);},[]);
 const key=JSON.stringify([filters,cursor,revision]);
 const current=result?.key===key?result:null,data=current?.data,loading=!current,error=current?.error;
 useEffect(()=>{
  const controller=new AbortController();
  fetchSecurityEvents(securityParams(filters,cursor),controller.signal).then(data=>{
   if(!controller.signal.aborted)setResult({key,data});
  }).catch(err=>{if(!controller.signal.aborted)setResult({key,error:err.response?.data?.message||"Unable to load security events."});});
  return ()=>controller.abort();
 },[filters,cursor,key,token]);
 useEffect(()=>{
  let active=true,timer=null;setConnected(false);
  const origin=import.meta.env.VITE_SOCKET_URL||resolveSocketOrigin(import.meta.env.VITE_API_BASE_URL||"http://localhost:5000/api/v1",window.location.origin);
  const socket=io(origin,{auth:{token},autoConnect:false,reconnection:true,reconnectionDelay:1000,reconnectionDelayMax:10000,timeout:10000});
  // Coalesce events: at most one automatic refresh per 5 seconds.
  function schedule(){
   if(!active)return;
   if(!newestRef.current){setNewActivity(true);return;}
   if(timer)return;
   timer=setTimeout(()=>{timer=null;if(active){if(newestRef.current)refresh();else setNewActivity(true);}},5000);
  }
  const onConnect=()=>{if(active){setConnected(true);schedule();}};
  const onDisconnect=()=>{if(active)setConnected(false);};
  const onError=()=>{if(active)setConnected(false);};
  socket.on("connect",onConnect);socket.on("disconnect",onDisconnect);socket.on("connect_error",onError);socket.on("security:changed",schedule);socket.connect();
  const poll=setInterval(()=>{if(document.visibilityState==="visible"){schedule();if(!socket.active&&!socket.connected)socket.connect();}},30000);
  const visible=()=>{if(document.visibilityState==="visible")schedule();};
  document.addEventListener("visibilitychange",visible);
  return ()=>{active=false;clearTimeout(timer);clearInterval(poll);document.removeEventListener("visibilitychange",visible);
   socket.off("connect",onConnect);socket.off("disconnect",onDisconnect);socket.off("connect_error",onError);socket.off("security:changed",schedule);socket.disconnect();};
 },[token,refresh]);
 const set=(field,value)=>{setDraft(d=>({...d,[field]:value}));setValidation("");};
 function apply(e){e.preventDefault();const message=validateSecurityFilters(draft);if(message){setValidation(message);return;}
  setFilters({...draft});refresh();}
 function reset(){const fresh=initial();setDraft(fresh);setFilters(fresh);setValidation("");refresh();}
 const stats=pageStats(data?.items),value=n=>data?n:"—";
 return <main className="ffs-page">
  <header className="ffs-header"><div className="ffs-title"><span><ShieldCheck size={27}/></span><div><h1>Security center</h1><p>Monitor suspicious activity and enforced transaction limits.</p></div></div>
   <div className="ffs-header-actions"><Link to="/admin/audit-logs" className="ffs-btn"><ClipboardList size={17}/> Audit logs</Link><button type="button" className="ffs-btn primary" disabled={loading} onClick={refresh}><RefreshCw size={16}/> Refresh</button></div>
  </header>
  <div className="ffs-status"><span className={connected?"online":"offline"}><Radio size={15}/>{connected?"Live security signals connected":"Live signals unavailable · periodic refresh"}</span><span><Clock size={14}/> All times in IST</span></div>
  <div className="ffs-metrics"><Metric Icon={Activity} label="Events on this page" tone="neutral" value={value(stats.total)}/><Metric Icon={ShieldAlert} label="Blocked on this page" tone="danger" value={value(stats.blocked)}/><Metric Icon={AlertTriangle} label="Flagged on this page" tone="warning" value={value(stats.flagged)}/></div>
  <form onSubmit={apply} className="ffs-card ffs-filter"><div className="ffs-section-heading"><h2><Filter size={17}/> Filter activity</h2><button type="button" onClick={reset} className="ffs-link-btn">Reset filters</button></div>
   <div className="ffs-filter-grid"><label>From<input type="date" min="2000-01-01" max={todayIST()} required value={draft.from} onChange={e=>set("from",e.target.value)}/></label>
   <label>To<input type="date" min="2000-01-01" max={todayIST()} required value={draft.to} onChange={e=>set("to",e.target.value)}/></label>
   <label>Operation<select value={draft.operation} onChange={e=>set("operation",e.target.value)}><option value="">All operations</option>{Object.entries(operations).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <label>Decision<select value={draft.decision} onChange={e=>set("decision",e.target.value)}><option value="">All decisions</option>{Object.entries(decisions).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <button className="ffs-btn primary" type="submit">Apply filters</button></div>
   {validation&&<p className="ffs-error" role="alert">{validation}</p>}
  </form>
  <section className="ffs-card ffs-events" aria-busy={loading}>
   <div className="ffs-section-heading ffs-events-head"><div><h2>Security activity</h2><p>{filters.from} – {filters.to} · newest first</p></div>{newActivity&&<button type="button" className="ffs-btn primary" onClick={refresh}>New activity — refresh</button>}</div>
   <div className="ffs-columns"><span>Activity / rules</span><span>Risk score</span><span>Amount</span><span>Date & time</span><span>Decision</span><span/></div>
   {loading?<div className="ffs-empty">Loading security activity…</div>:error?<div className="ffs-empty" role="alert">{error}<button type="button" className="ffs-btn" onClick={refresh}>Try again</button></div>:data?.items.length?data.items.map(item=><SecurityEvent key={item.id} item={item}/>):<div className="ffs-empty"><ShieldCheck size={34}/><strong>No matching security events</strong><span>Try a different date range or filter.</span></div>}
   <footer className="ffs-pagination"><span>Page {cursors.length} · Expand an event for identifiers.</span><div><button type="button" className="ffs-btn" disabled={loading||newest} onClick={()=>setCursors(v=>v.slice(0,-1))}><ChevronLeft size={16}/> Newer</button><button type="button" className="ffs-btn" disabled={loading||!data?.pagination.hasNextPage} onClick={()=>setCursors(v=>[...v,data.pagination.nextCursor])}>Older <ChevronRight size={16}/></button></div></footer>
  </section>
  <aside className="ffs-explanation"><ShieldAlert size={20}/><p><strong>Risk signals are not fraud verdicts.</strong> Scores represent demo rules, not probabilities. Flagged transactions have committed; blocked transactions have no new ledger entry. Security events are best-effort and may arrive shortly after requests.</p></aside>
 </main>;
}
export default function SecurityDashboard(){
 const {user,accessToken,isAuthenticated}=useSelector(s=>s.auth);
 if(!isAuthenticated||user?.role!=="ADMIN"||!user?.id||!accessToken)return null;
 return <Screen key={user.id} token={accessToken}/>;
}

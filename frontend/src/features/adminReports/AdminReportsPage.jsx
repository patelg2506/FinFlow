import { useEffect,useRef,useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { Users,UserCheck,UserX,Wallet,ArrowDownLeft,ArrowUpRight,ArrowLeftRight,BarChart3,CalendarDays,Download,RefreshCw,ChevronLeft,ChevronRight,ShieldCheck,Search } from "lucide-react";
import { presetRange,todayIST,validateReportRange,reportListParams,validReference,count,adminMoney,sourceName,rangeText,istTime } from "./reportCore";
import { getAdminOverview,getAdminTransactions,exportAdminTransactions,reportError } from "./reportService";
import { LedgerChart,ActivityChart,StatusChart,formatPeriod } from "./ReportCharts";
import "./adminReports.css";

const initialFilters={reference:"",direction:"",source:""};
function Metric({label,value,icon:Icon,type="default",hint}) {
  return <article className={`ffr-metric ${type}`}><div className="ffr-metric-icon"><Icon size={20}/></div><div><span>{label}</span><strong>{value}</strong>{hint&&<small>{hint}</small>}</div></article>;
}
function TrendTable({data}) {
  return <details className="ffr-details"><summary>View chart values</summary>
    <div className="ffr-table-wrap" tabIndex={0} role="region" aria-label="Chart values">
      <table className="ffr-table"><thead><tr><th>Period</th><th>Credits</th><th>Debits</th><th>Ledger entries</th><th>Transfers</th><th>Transfer volume</th><th>New users</th></tr></thead>
        <tbody>{data.series.map(b=><tr key={b.period}><td>{formatPeriod(b.period,data.range.groupBy)}</td><td>{adminMoney(b.creditPaise)}</td><td>{adminMoney(b.debitPaise)}</td><td>{count(b.ledgerEntryCount)}</td><td>{count(b.transferCount)}</td><td>{adminMoney(b.transferVolumePaise)}</td><td>{count(b.newUsers)}</td></tr>)}</tbody></table></div></details>;
}
function TransactionsTable({items}) {
  return <div className="ffr-table-wrap" tabIndex={0} role="region" aria-label="Ledger report; scroll horizontally on smaller screens"><table className="ffr-table">
    <caption className="ffr-sr-only">Committed INR ledger records, newest first</caption>
    <thead><tr><th scope="col">Date (IST)</th><th scope="col">Reference</th><th scope="col">Wallet suffix</th><th scope="col">Source</th><th scope="col">Direction</th><th scope="col" className="num">Amount</th></tr></thead>
    <tbody>{items.map(item=><tr key={item.reference}><td>{istTime(item.createdAt)}</td><td className="ffr-ref">{item.reference}</td><td>…{item.walletSuffix}</td><td>{sourceName(item.source)}</td>
      <td><span className={`ffr-badge ${item.direction.toLowerCase()}`}>{item.direction}</span></td><td className="num"><strong>{adminMoney(item.amountPaise)}</strong></td></tr>)}</tbody>
    </table></div>;
}
function Screen() {
  const [draft,setDraft]=useState(()=>presetRange(30));
  const [range,setRange]=useState(draft);
  const [filterDraft,setFilterDraft]=useState(initialFilters);
  const [filters,setFilters]=useState(initialFilters);
  const [page,setPage]=useState(1);
  const [version,setVersion]=useState(0);
  const [overview,setOverview]=useState(null);
  const [report,setReport]=useState(null);
  const [rangeError,setRangeError]=useState("");
  const [searchError,setSearchError]=useState("");
  const [fileError,setFileError]=useState("");
  const [exporting,setExporting]=useState(false);
  const exportRef=useRef(null);
  const overviewKey=`${range.from}:${range.to}:${range.groupBy}:${version}`;
  const listKey=JSON.stringify([range.from,range.to,filters,page,version]);
  const ov=overview?.key===overviewKey?overview:null;
  const tx=report?.key===listKey?report:null;
  const current=ov?.data?.current, totals=ov?.data?.totals, pager=tx?.data?.pagination;

  useEffect(()=>{
    const c=new AbortController();
    getAdminOverview(range,c.signal).then(data=>{if(!c.signal.aborted)setOverview({key:overviewKey,data});})
      .catch(async err=>{const error=await reportError(err);if(!c.signal.aborted)setOverview({key:overviewKey,error});});
    return ()=>c.abort();
  },[range,overviewKey]);
  useEffect(()=>{
    const c=new AbortController();
    getAdminTransactions(reportListParams(range,filters,page),c.signal)
      .then(data=>{if(!c.signal.aborted){ if(data.items.length===0&&page>1){setPage(Math.min(page-1,data.pagination.lastPage));return;}setReport({key:listKey,data});}})
      .catch(async err=>{const error=await reportError(err);if(!c.signal.aborted)setReport({key:listKey,error});});
    return ()=>c.abort();
  },[range,filters,page,listKey]);
  useEffect(()=>()=>exportRef.current?.abort(),[]);
  const refresh=()=>setVersion(v=>v+1);
  function choosePreset(days) { const next=presetRange(days);setDraft(next);setRange(next);setRangeError("");setFileError("");setPage(1);refresh(); }
  function applyRange(e) {
    e.preventDefault();const error=validateReportRange(draft,todayIST());if(error)return setRangeError(error);
    setRange({...draft});setRangeError("");setFileError("");setPage(1);refresh();
  }
  function applySearch(e) {
    e.preventDefault();if(!validReference(filterDraft.reference))return setSearchError("Enter a hexadecimal UUID reference prefix.");
    setSearchError("");setFileError("");setFilters({...filterDraft,reference:filterDraft.reference.trim()});setPage(1);
  }
  async function download() {
    if(exportRef.current||!tx?.data)return;
    const c=new AbortController();exportRef.current=c;setExporting(true);setFileError("");
    try {await exportAdminTransactions(reportListParams(range,filters),c.signal);}
    catch(err){const error=await reportError(err);if(!c.signal.aborted)setFileError(error);}
    finally {if(exportRef.current===c)exportRef.current=null;if(!c.signal.aborted)setExporting(false);}
  }
  return <main className="ffr-page">
    <header className="ffr-header"><div className="ffr-title"><span className="ffr-title-icon"><BarChart3 size={25}/></span><div><h1>Admin Reports</h1><p>Platform activity and simulated wallet reporting</p></div></div>
      <div className="ffr-actions"><Link className="ffr-btn" to="/admin"><Users size={17}/> User management</Link><button className="ffr-btn primary" type="button" disabled={exporting||!ov||!tx} onClick={refresh}><RefreshCw size={17}/> Refresh</button></div></header>
    <section className="ffr-card ffr-current" aria-busy={!ov}>
      <div className="ffr-section"><div><h2>Current platform totals</h2><p>All-time accounts and current INR wallet balances; independent of date filters.</p></div><ShieldCheck size={22}/></div>
      {ov?.error&&<div className="ffr-error" role="alert">{ov.error}<button type="button" onClick={refresh}>Retry</button></div>}
      <div className="ffr-metrics current">
        <Metric label="Registered users" value={count(current?.totalUsers)} icon={Users}/>
        <Metric label="Active accounts" value={count(current?.activeUsers)} icon={UserCheck} type="green"/>
        <Metric label="Blocked accounts" value={count(current?.blockedUsers)} icon={UserX} type="orange"/>
        <Metric label="INR wallets" value={count(current?.walletCount)} icon={Wallet}/>
        <Metric label="Combined wallet balance" value={adminMoney(current?.totalWalletBalancePaise)} icon={Wallet} type="dark"/>
      </div>
      {current&&<div className="ffr-account-info"><span>Administrators: <strong>{count(current.totalAdmins)}</strong></span><span>Regular users: <strong>{count(current.regularUsers)}</strong></span>{current.otherRoleUsers>0&&<span>Other roles: {count(current.otherRoleUsers)}</span>}</div>}
    </section>
    <form className="ffr-card ffr-filter" onSubmit={applyRange}>
      <div><h2><CalendarDays size={19}/> Reporting period</h2><div className="ffr-presets">{[[7,"7 days"],[30,"30 days"],[90,"90 days"],[365,"1 year"]].map(([days,label])=><button key={days} type="button" className="ffr-btn" disabled={exporting} onClick={()=>choosePreset(days)}>{label}</button>)}</div></div>
      <div className="ffr-fields">
        <label>From<input type="date" required min="2000-01-01" max={todayIST()} value={draft.from} disabled={exporting} onChange={e=>setDraft(v=>({...v,from:e.target.value}))}/></label>
        <label>To<input type="date" required min="2000-01-01" max={todayIST()} value={draft.to} disabled={exporting} onChange={e=>setDraft(v=>({...v,to:e.target.value}))}/></label>
        <label>Chart grouping<select value={draft.groupBy} disabled={exporting} onChange={e=>setDraft(v=>({...v,groupBy:e.target.value}))}><option value="auto">Automatic</option><option value="day">Daily</option><option value="month">Monthly</option></select></label>
        <button className="ffr-btn primary" type="submit" disabled={exporting}>Apply dates</button>
      </div>{rangeError&&<p className="ffr-error" role="alert">{rangeError}</p>}
    </form>
    <div className="ffr-period"><strong>{rangeText(range)} (IST)</strong>{ov?.data&&<small>Fetched {istTime(ov.data.generatedAt)} IST</small>}</div>
    <section className="ffr-metrics activity" aria-label="Selected-period activity" aria-busy={!ov}>
      <Metric label="Total ledger credits" icon={ArrowDownLeft} type="green" value={adminMoney(totals?.creditPaise)} hint={totals?count(totals.creditCount)+" credit entries":undefined}/>
      <Metric label="Total ledger debits" icon={ArrowUpRight} type="orange" value={adminMoney(totals?.debitPaise)} hint={totals?count(totals.debitCount)+" debit entries":undefined}/>
      <Metric label="Ledger entries" icon={BarChart3} value={count(totals?.ledgerEntryCount)}/>
      <Metric label="Completed transfers" icon={ArrowLeftRight} value={count(totals?.transferCount)}/>
      <Metric label="Transfer volume" icon={ArrowLeftRight} value={adminMoney(totals?.transferVolumePaise)} hint="Each transfer counted once"/>
      <Metric label="New registrations" icon={Users} value={count(totals?.newUsers)}/>
    </section>
    {ov?.data?<>
      <div className="ffr-charts"><section className="ffr-card"><h2>Ledger activity</h2><p className="ffr-sub">Gross credits and debits, including internal transfers.</p><LedgerChart series={ov.data.series} groupBy={ov.data.range.groupBy}/></section>
        <section className="ffr-card"><h2>Current account status</h2><p className="ffr-sub">Active means enabled, not currently online.</p><StatusChart current={current}/></section>
        <section className="ffr-card wide"><h2>New registrations and transfers</h2><ActivityChart series={ov.data.series} groupBy={ov.data.range.groupBy}/></section></div>
      <TrendTable data={ov.data}/>
    </>:!ov&&<div className="ffr-card ffr-empty">Loading dashboard metrics…</div>}
    <section className="ffr-card ffr-ledger" aria-busy={!tx}>
      <div className="ffr-section"><div><h2>Transaction report</h2><p>Committed INR ledger entries · newest first</p></div><button type="button" className="ffr-btn primary" disabled={exporting||!tx?.data} onClick={download}><Download size={17}/>{exporting?"Exporting…":"Export CSV"}</button></div>
      <form className="ffr-search" onSubmit={applySearch}>
        <label>Reference prefix<input type="search" placeholder="Search transaction reference" value={filterDraft.reference} maxLength={36} disabled={exporting} onChange={e=>setFilterDraft(v=>({...v,reference:e.target.value}))}/></label>
        <label>Direction<select value={filterDraft.direction} disabled={exporting} onChange={e=>setFilterDraft(v=>({...v,direction:e.target.value}))}><option value="">All</option><option value="CREDIT">Credit</option><option value="DEBIT">Debit</option></select></label>
        <label>Source<select value={filterDraft.source} disabled={exporting} onChange={e=>setFilterDraft(v=>({...v,source:e.target.value}))}><option value="">All sources</option><option value="DEMO_TOPUP">Top-up</option><option value="DEMO_SPEND">Spending</option><option value="WALLET_TRANSFER">Transfer</option></select></label>
        <button className="ffr-btn" type="submit" disabled={exporting}><Search size={16}/> Apply</button><button className="ffr-btn" type="button" disabled={exporting} onClick={()=>{setFilterDraft(initialFilters);setFilters(initialFilters);setSearchError("");setFileError("");setPage(1);}}>Clear</button>
      </form>
      {(searchError||fileError||tx?.error)&&<div className="ffr-error" role="alert">{searchError||fileError||tx.error}{tx?.error&&<button type="button" onClick={refresh}>Retry</button>}</div>}
      {!tx?<div className="ffr-empty">Loading transactions…</div>:tx.data?.items.length?<TransactionsTable items={tx.data.items}/>:tx.data&&<div className="ffr-empty">No transactions match the selected filters.</div>}
      {pager&&<div className="ffr-pagination"><span>{count(pager.total)} matching entries{pager.capped?" · Narrow filters to browse beyond page 1,000":""}</span><div><button className="ffr-btn" disabled={!pager.hasPreviousPage||exporting} onClick={()=>setPage(p=>p-1)} aria-label="Previous page"><ChevronLeft size={17}/></button><span>Page {pager.page} / {pager.lastPage}</span><button className="ffr-btn" disabled={!pager.hasNextPage||exporting} onClick={()=>setPage(p=>p+1)} aria-label="Next page"><ChevronRight size={17}/></button></div></div>}
      <p className="ffr-note">CSV includes every matching row up to 5,000, not only the current page. Wallet suffixes are not unique identifiers. No user emails, names or full wallet IDs are shown.</p>
    </section>
    <p className="ffr-note">MongoDB and MySQL are independently sampled; this is operational reporting for the learning project, not an audited financial statement. Internal transfers create both a debit and a credit, so gross ledger volume is not external revenue.</p>
  </main>;
}
export default function AdminReportsPage() {
  const {user,isAuthenticated}=useSelector(state=>state.auth);
  if(!isAuthenticated||!user?.id||user.role!=="ADMIN")return null;
  return <Screen key={user.id}/>;
}

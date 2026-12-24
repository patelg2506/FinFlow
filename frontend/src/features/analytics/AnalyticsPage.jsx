import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  Wallet, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Receipt, CalendarDays,
  RefreshCw, ChartNoAxesCombined, ArrowRight,
} from "lucide-react";
import { getAnalyticsOverview } from "./analyticsService";
import { todayIST, presetRange, validateRange } from "./analyticsDates";
import { FlowChart, BalanceChart, OutflowChart, formatPaise, periodLabel, sourceLabel } from "./AnalyticsCharts";
import "./analytics.css";

const formatDate = value => new Date(value + "T00:00:00Z").toLocaleDateString("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const formatTime = value => new Date(value).toLocaleString("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
}) + " IST";
const getError = error => error.response?.data?.message || error.message || "Unable to load analytics.";
const showMoney = value => value === undefined ? "—" : formatPaise(value);
const signedMoney = value => value === undefined ? "—" : value > 0 ? "+" + formatPaise(value) : formatPaise(value);
const presets = [{ days: 7, label: "7 days" }, { days: 30, label: "30 days" },
  { days: 90, label: "90 days" }, { days: 365, label: "1 year" }];

function Metric({ icon: Icon, type, label, value, hint }) {
  return <article className="ff-analytics-metric">
    <span className={`ff-analytics-symbol ${type}`}><Icon size={21}/></span>
    <div><span>{label}</span><strong>{value}</strong>{hint && <small>{hint}</small>}</div>
  </article>;
}

function TrendTable({ series, groupBy }) {
  return <details className="ff-analytics-details">
    <summary>View chart data</summary>
    <div className="ff-analytics-table-wrap">
      <table className="ff-analytics-table">
        <caption className="ff-analytics-sr-only">Detailed cash flow and closing balances</caption>
        <thead><tr><th>Period</th><th>Money in</th><th>Money out</th><th>Net flow</th><th>Closing balance</th><th>Entries</th></tr></thead>
        <tbody>{series.map(item => <tr key={item.period}>
          <td>{periodLabel(item.period, groupBy)}</td><td>{formatPaise(item.creditPaise)}</td><td>{formatPaise(item.debitPaise)}</td>
          <td>{signedMoney(item.netPaise)}</td><td>{formatPaise(item.closingBalancePaise)}</td><td>{item.transactionCount}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>;
}

function AnalyticsScreen({ overview }) {
  const [preset, setPreset] = useState(30);
  const [draft, setDraft] = useState(() => presetRange(30));
  const [applied, setApplied] = useState(draft);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState(null);
  const [filterError, setFilterError] = useState("");
  const key = `${applied.from}:${applied.to}:${applied.groupBy}:${revision}`;
  const data = state?.key === key ? state.data : null;
  const error = state?.key === key ? state.error : "";
  const loading = state?.key !== key;

  useEffect(() => {
    const controller = new AbortController();
    getAnalyticsOverview(applied, controller.signal).then(result => {
      if (!controller.signal.aborted) setState({ key, data: result, error: "" });
    }).catch(err => {
      if (!controller.signal.aborted) setState({ key, data: null, error: getError(err) });
    });
    return () => controller.abort();
  }, [applied, key]);

  function choosePreset(days) {
    const range = presetRange(days);
    setPreset(days); setDraft(range); setApplied(range); setFilterError("");
  }
  function apply(event) {
    event.preventDefault();
    const validation = validateRange(draft);
    if (validation) return setFilterError(validation);
    setFilterError(""); setPreset(null); setApplied({ ...draft });
  }
  const summary = data?.summary;
  const active = Boolean(summary?.transactionCount);
  const rangeLabel = data ? formatDate(data.range.from) + " – " + formatDate(data.range.to) : formatDate(applied.from) + " – " + formatDate(applied.to);
  const granularity = data?.range.groupBy === "month" ? "Monthly" : "Daily";

  return <section className="ff-analytics-page" aria-busy={loading}>
    <header className="ff-analytics-header">
      <div><h1>{overview ? "Dashboard" : "Analytics"}</h1><p>Understand the movement of your simulated wallet funds.</p></div>
      <div className="ff-analytics-actions">
        <button className="ff-analytics-btn" onClick={() => setRevision(v => v + 1)} disabled={loading}><RefreshCw size={17}/> Refresh</button>
        {overview && <Link className="ff-analytics-btn primary" to="/analytics"><ChartNoAxesCombined size={17}/> View analytics</Link>}
      </div>
    </header>
    <section className="ff-analytics-filter-card" aria-label="Analytics date range">
      <div className="ff-analytics-filter-top"><div><span className="ff-analytics-date"><CalendarDays size={17}/> {rangeLabel}</span><p>Selected period · India Standard Time</p></div>
        <div className="ff-analytics-presets">{presets.map(item => <button key={item.days} type="button" aria-pressed={preset === item.days} className={preset === item.days ? "selected" : ""} onClick={() => choosePreset(item.days)}>{item.label}</button>)}</div>
      </div>
      {!overview && <form className="ff-analytics-form" onSubmit={apply}>
        <label>From<input type="date" min="2000-01-01" max={todayIST()} value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} required/></label>
        <label>To<input type="date" min="2000-01-01" max={todayIST()} value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })} required/></label>
        <label>Group by<select value={draft.groupBy} onChange={e => setDraft({ ...draft, groupBy: e.target.value })}><option value="auto">Automatic</option><option value="day">Day</option><option value="month">Month</option></select></label>
        <button className="ff-analytics-btn primary" type="submit">Apply filters</button>
      </form>}
      {filterError && <p className="ff-analytics-error" role="alert">{filterError}</p>}
    </section>
    {error && <div className="ff-analytics-error" role="alert">{error} <button className="ff-analytics-btn small" onClick={() => setRevision(v => v + 1)}>Retry</button></div>}
    {loading && <p className="ff-analytics-loading" role="status">Loading analytics…</p>}
    <div className="ff-analytics-summary">
      <article className="ff-analytics-balance"><div><span>Current wallet balance</span><Wallet size={24}/></div><strong>{showMoney(data?.currentBalancePaise)}</strong><Link to="/wallet">Manage wallet <ArrowRight size={16}/></Link></article>
      <Metric icon={ArrowDownLeft} type="credit" label="Money in" value={showMoney(summary?.creditPaise)} hint={summary ? `${summary.creditCount} credits in period` : "Selected period"}/>
      <Metric icon={ArrowUpRight} type="debit" label="Money out" value={showMoney(summary?.debitPaise)} hint={summary ? `${summary.debitCount} debits in period` : "Selected period"}/>
      <Metric icon={ArrowLeftRight} type="neutral" label="Net flow" value={signedMoney(summary?.netPaise)} hint={summary ? `${summary.transactionCount} ledger entries` : "Money in minus money out"}/>
    </div>
    {data && <>
      <div className={overview ? "ff-analytics-full" : "ff-analytics-chart-grid"}>
        <section className="ff-analytics-card">
          <header><div><h2>Cash flow</h2><p>{granularity} credits and debits in the selected period</p></div></header>
          {active ? <FlowChart series={data.series} groupBy={data.range.groupBy}/> : <div className="ff-analytics-empty"><ChartNoAxesCombined size={28}/><p>No transactions in this date range.</p><Link to="/wallet">Manage wallet →</Link></div>}
          {!overview && <TrendTable series={data.series} groupBy={data.range.groupBy}/>}
        </section>
        {!overview && <section className="ff-analytics-card">
          <header><div><h2>Money out by source</h2><p>Distribution of debits in this period</p></div></header>
          <OutflowChart bySource={data.bySource} total={summary.debitPaise}/>
        </section>}
      </div>
      {!overview && <section className="ff-analytics-card">
        <header><div><h2>Wallet balance trend</h2><p>Closing balance at the end of each chart period</p></div></header>
        <div className="ff-analytics-opening"><div><span>Opening balance</span><strong>{formatPaise(summary.openingBalancePaise)}</strong></div><div><span>Period closing balance</span><strong>{formatPaise(summary.closingBalancePaise)}</strong></div></div>
        <BalanceChart series={data.series} groupBy={data.range.groupBy}/>
      </section>}
      {!overview && <section className="ff-analytics-card">
        <header><div><h2>Transaction sources</h2><p>Amounts and entries grouped by recorded source</p></div></header>
        {!data.bySource.length ? <div className="ff-analytics-empty">No recorded sources.</div> :
          <div className="ff-analytics-table-wrap"><table className="ff-analytics-table"><thead><tr><th>Source</th><th>Money in</th><th>Money out</th><th>Entries</th></tr></thead>
            <tbody>{data.bySource.map(item => <tr key={item.source}><td>{sourceLabel(item.source)}</td><td>{formatPaise(item.creditPaise)}</td><td>{formatPaise(item.debitPaise)}</td><td>{item.transactionCount}</td></tr>)}</tbody>
          </table></div>}
      </section>}
      <section className="ff-analytics-card">
        <header className="ff-analytics-recent-heading"><div><h2>Recent transactions</h2><p>Latest five committed entries within this range</p></div><Link to="/transactions">All transactions →</Link></header>
        {!data.recentTransactions.length ? <div className="ff-analytics-empty"><Receipt size={30}/><p>No transactions to display.</p></div> :
          <ul className="ff-analytics-recent">{data.recentTransactions.map(entry => {
            const credit = entry.direction === "CREDIT";
            return <li key={entry.reference}><span className={`ff-analytics-symbol ${credit ? "credit" : "debit"}`}>{credit ? <ArrowDownLeft size={21}/> : <ArrowUpRight size={21}/>}</span>
              <div><strong>{sourceLabel(entry.source)}</strong><span>{formatTime(entry.createdAt)}</span></div>
              <section className="ff-analytics-recent-value"><strong className={credit ? "ff-analytics-positive" : ""}>{credit ? "+" : "−"}{formatPaise(entry.amountPaise)}</strong><span>Balance: {formatPaise(entry.balanceAfterPaise)}</span></section>
            </li>;
          })}</ul>}
      </section>
      <p className="ff-analytics-note">Money in and money out represent wallet ledger movement, including simulated top-ups, spending and transfers. They are not verified income or business expenses.</p>
    </>}
  </section>;
}

export default function AnalyticsPage({ overview = false }) {
  const userId = useSelector(state => state.auth.user?.id);
  return userId ? <AnalyticsScreen key={userId} overview={overview}/> : null;
}

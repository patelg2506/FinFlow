import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { FileText, CalendarDays, Download, FileSpreadsheet, ArrowDownLeft, ArrowUpRight, Wallet, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { statementToday, monthRange, validateStatementRange, money, entryLabel, displayDate, displayTime } from "./statementCore";
import { getStatement, getStatementFile, downloadBlob, statementError } from "./statementService";
import "./statements.css";

function Metric({ label, amount, type, icon: Icon, currency }) {
  return <article className={`ffs-metric ${type}`}>
    <span className="ffs-metric-icon"><Icon size={20}/></span>
    <div><span>{label}</span><strong>{money(amount, currency)}</strong></div>
  </article>;
}

function LedgerTable({ items, currency }) {
  return <div className="ffs-table-wrap" tabIndex={0} role="region" aria-label="Statement transactions. Scroll horizontally on small screens.">
    <table className="ffs-table">
      <caption className="ffs-sr-only">Chronological wallet ledger for selected dates</caption>
      <thead><tr>
        <th scope="col">Date &amp; time (IST)</th>
        <th scope="col">Transaction / Reference</th>
        <th scope="col" className="num">Credit</th>
        <th scope="col" className="num">Debit</th>
        <th scope="col" className="num">Balance</th>
      </tr></thead>
      <tbody>{items.map(item => <tr key={item.reference}>
        <td>{displayTime(item.createdAt)}</td>
        <td><div className="ffs-entry">
          <span className={`ffs-entry-icon ${item.direction.toLowerCase()}`}>{item.direction === "CREDIT" ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={17}/>}</span>
          <div><strong>{entryLabel(item.source, item.direction)}</strong><small>{item.reference}</small></div>
        </div></td>
        <td className="num credit">{item.direction === "CREDIT" ? money(item.amountPaise, currency) : "—"}</td>
        <td className="num debit">{item.direction === "DEBIT" ? money(item.amountPaise, currency) : "—"}</td>
        <td className="num balance">{money(item.balanceAfterPaise, currency)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function StatementScreen() {
  const today = statementToday();
  const [mode, setMode] = useState("month");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [draft, setDraft] = useState(() => monthRange(today.slice(0, 7), today));
  const [applied, setApplied] = useState(draft);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [filterError, setFilterError] = useState("");
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState("");
  const exportRequest = useRef(null);
  const key = `${applied.from}:${applied.to}:${page}:${revision}`;
  const current = result?.key === key ? result : null;
  const data = current?.data;
  const loading = !current;
  const error = current?.error || "";
  const busy = Boolean(exporting);

  useEffect(() => {
    const controller = new AbortController();
    getStatement(applied, page, controller.signal).then(value => {
      if (!controller.signal.aborted) setResult({ key, data: value, error: "" });
    }).catch(async err => {
      const message = await statementError(err);
      if (!controller.signal.aborted) setResult({ key, data: null, error: message });
    });
    return () => controller.abort();
  }, [applied, page, key]);
  useEffect(() => () => exportRequest.current?.abort(), []);

  function changeMonth(value) {
    setMonth(value);
    const range = monthRange(value, today);
    if (range) setDraft(range);
    else setDraft({ from: "", to: "" });
    setFilterError("");
  }
  function apply(event) {
    event.preventDefault();
    const range = mode === "month" ? monthRange(month, today) : draft;
    const message = range ? validateStatementRange(range, today) : "Select a valid month.";
    if (message) return setFilterError(message);
    setFilterError(""); setExportError(""); setApplied({ ...range }); setPage(1); setRevision(v => v + 1);
  }
  async function exportFile(type) {
    if (!data || exportRequest.current) return;
    const controller = new AbortController();
    exportRequest.current = controller;
    setExporting(type); setExportError("");
    try {
      const file = await getStatementFile(applied, type, controller.signal);
      if (!controller.signal.aborted) downloadBlob(file);
    } catch (err) {
      const message = await statementError(err);
      if (!controller.signal.aborted) setExportError(message);
    } finally {
      if (exportRequest.current === controller) exportRequest.current = null;
      if (!controller.signal.aborted) setExporting("");
    }
  }

  const summary = data?.summary, pager = data?.pagination, currency = data?.currency || "INR";
  return <section className="ffs-page" aria-label="Wallet statements">
    <header className="ffs-header">
      <div className="ffs-heading"><div className="ffs-heading-icon"><FileText size={26}/></div><div>
        <h1>Statements</h1><p>View historical wallet balances and export your transaction records.</p>
      </div></div>
      <div className="ffs-header-actions">
        <button type="button" className="ffs-button" onClick={() => setRevision(v => v + 1)} disabled={loading || busy}><RefreshCw size={16}/> Refresh</button>
        <button type="button" className="ffs-button" onClick={() => exportFile("csv")} disabled={!data || busy}><FileSpreadsheet size={17}/>{exporting === "csv" ? "Exporting…" : "Export CSV"}</button>
        <button type="button" className="ffs-button primary" onClick={() => exportFile("pdf")} disabled={!data || busy}><Download size={17}/>{exporting === "pdf" ? "Preparing PDF…" : "Download PDF"}</button>
      </div>
    </header>
    <form className="ffs-filter" onSubmit={apply}>
      <div className="ffs-filter-type"><span><CalendarDays size={18}/> Statement period</span>
        <div className="ffs-tabs" aria-label="Period selection">
          <button type="button" aria-pressed={mode === "month"} disabled={busy} onClick={() => { setMode("month"); changeMonth(month); }}>Monthly</button>
          <button type="button" aria-pressed={mode === "custom"} disabled={busy} onClick={() => { setMode("custom"); setFilterError(""); }}>Custom range</button>
        </div>
      </div>
      <div className="ffs-fields">
        {mode === "month" ? <label>Month<input type="month" min="2000-01" max={today.slice(0, 7)} value={month} disabled={busy} required onChange={e => changeMonth(e.target.value)}/></label> :
          <><label>From date<input type="date" min="2000-01-01" max={today} required disabled={busy} value={draft.from} onChange={e => { setDraft(v => ({ ...v, from: e.target.value })); setFilterError(""); }}/></label>
            <label>To date<input type="date" min="2000-01-01" max={today} required disabled={busy} value={draft.to} onChange={e => { setDraft(v => ({ ...v, to: e.target.value })); setFilterError(""); }}/></label></>}
        <button className="ffs-button primary" type="submit" disabled={busy}>Apply period</button>
      </div>
      {filterError && <p role="alert" className="ffs-error">{filterError}</p>}
    </form>
    {exportError && <div className="ffs-error ffs-banner" role="alert">{exportError}</div>}
    <div className="ffs-period"><strong>{displayDate(applied.from)} – {displayDate(applied.to)}</strong>
      <span>{data ? data.walletLabel + " · " + currency : "Wallet statement"} · Asia/Kolkata (IST)</span></div>
    {error && <div className="ffs-error ffs-banner" role="alert">{error} <button type="button" onClick={() => setRevision(v => v + 1)}>Retry</button></div>}
    <div className="ffs-metrics" aria-busy={loading}>
      <Metric label="Opening balance" amount={summary?.openingBalancePaise} currency={currency} icon={Wallet} type="opening"/>
      <Metric label="Total credits" amount={summary?.creditPaise} currency={currency} icon={ArrowDownLeft} type="credit"/>
      <Metric label="Total debits" amount={summary?.debitPaise} currency={currency} icon={ArrowUpRight} type="debit"/>
      <Metric label="Closing balance" amount={summary?.closingBalancePaise} currency={currency} icon={Wallet} type="closing"/>
    </div>
    <article className="ffs-ledger" aria-busy={loading}>
      <div className="ffs-ledger-head"><div><h2>Transaction statement</h2><p>{summary ? `${summary.transactionCount} committed transactions` : "Selected period"} · Oldest first</p></div>
        {data && <small>Generated {displayTime(data.generatedAt)} IST</small>}
      </div>
      {loading ? <div className="ffs-empty"><span className="ffs-spinner"/> Loading statement…</div>
        : data?.items.length ? <LedgerTable items={data.items} currency={currency}/>
        : data && <div className="ffs-empty"><FileText size={30}/><strong>No transactions in this period</strong><p>Opening and closing balances are shown above. Choose another period to see more activity.</p></div>}
      {pager && pager.total > 0 && <footer className="ffs-pagination">
        <span>Showing {(pager.page - 1) * pager.limit + 1}–{Math.min(pager.page * pager.limit, pager.total)} of {pager.total}</span>
        <div><button type="button" className="ffs-button" aria-label="Previous statement page" disabled={!pager.hasPreviousPage || busy} onClick={() => setPage(p => p - 1)}><ChevronLeft size={17}/></button>
          <span>Page {pager.page} of {pager.totalPages}</span>
          <button type="button" className="ffs-button" aria-label="Next statement page" disabled={!pager.hasNextPage || busy} onClick={() => setPage(p => p + 1)}><ChevronRight size={17}/></button></div>
      </footer>}
    </article>
    <p className="ffs-note">Exports include the entire applied period (not just the displayed page). Statements report simulated wallet activity; they are not bank statements.</p>
  </section>;
}
export default function StatementsPage() {
  const userId = useSelector(state => state.auth.user?.id);
  if (!userId) return null;
  return <StatementScreen key={userId}/>;
}

import MfaTransactionField from "../mfa/MfaTransactionField";
import { validTotp } from "../mfa/mfaUiCore";
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, Download, Receipt, Search, RefreshCw, X, Wallet, ChevronLeft, ChevronRight } from "lucide-react";
import { getWallet } from "../wallet/walletService";
import { getTransactions, getTransaction, debitTransaction, exportStatement } from "./transactionService";
import "./transactions.css";

const EMPTY = { direction: "", reference: "", from: "", to: "" };
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const amountText = (paise) => money.format(paise / 100);
const dateText = (value) => new Date(value).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
}) + " IST";
const sourceLabel = (entry) => ({ DEMO_TOPUP: "Wallet top-up", DEMO_SPEND: "Simulated spend" }[entry.source] || entry.source);
const errorMessage = (error) => error.response?.data?.message || error.message || "Something went wrong.";
const cleanFilters = (filters) => Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ""));

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readPending(key) {
  try {
    const entry = JSON.parse(sessionStorage.getItem(key));
    return typeof entry?.amount === "string" && typeof entry?.key === "string" ? entry : null;
  } catch { return null; }
}

function ReceiptDialog({ reference, close }) {
  const dialog = useRef(null);
  const [entry, setEntry] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current.showModal();
    const node = dialog.current;
    return () => { if (node.open) node.close(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    getTransaction(reference, controller.signal).then((data) => {
      if (!controller.signal.aborted) setEntry(data);
    }).catch((err) => {
      if (!controller.signal.aborted) setError(errorMessage(err));
    });
    return () => controller.abort();
  }, [reference]);

  const receiptFields = entry ? [
    ["Reference", entry.reference], ["Date & time", dateText(entry.createdAt)],
    ["Type", entry.direction], ["Source", sourceLabel(entry)],
    ["Status", entry.status], ["Amount", amountText(entry.amountPaise)],
    ["Balance after", amountText(entry.balanceAfterPaise)],
  ] : [];

  function download() {
    const content = ["FinFlow — simulated transaction receipt", ...receiptFields.map(([name, value]) => name + ": " + value),
      "Demo funds only. Not a bank or payment receipt."].join("\n");
    saveBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), `finflow-receipt-${entry.reference}.txt`);
  }

  return <dialog className="ff-tx-dialog" ref={dialog} onCancel={(event) => { event.preventDefault(); close(); }} aria-labelledby="ff-receipt-title">
    <div className="ff-tx-receipt" aria-live="polite">
      <header><div><h2 id="ff-receipt-title">Transaction receipt</h2><p>FinFlow demo wallet</p></div>
        <button className="ff-tx-icon-btn ff-no-print" aria-label="Close receipt" onClick={close}><X size={21}/></button>
      </header>
      {error ? <p className="ff-tx-error" role="alert">{error}</p> : !entry ? <p role="status">Loading receipt…</p> : <>
        <div className="ff-tx-receipt-total"><span>{entry.direction === "CREDIT" ? "Received" : "Debited"}</span>
          <strong>{amountText(entry.amountPaise)}</strong><span className="ff-tx-status">Successful</span></div>
        <dl>{receiptFields.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        <p className="ff-tx-disclaimer">Simulated funds only. Not a real bank or payment receipt.</p>
        <div className="ff-tx-actions ff-no-print">
          <button className="ff-tx-btn" onClick={download}><Download size={17}/> Download receipt</button>
          <button className="ff-tx-btn primary" onClick={() => window.print()}>Print / Save PDF</button>
        </div>
      </>}
    </div>
  </dialog>;
}

function TransactionScreen({ userId }) {
  const [draft, setDraft] = useState({ ...EMPTY });
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [wallet, setWallet] = useState(null);
  const [walletError, setWalletError] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [filterError, setFilterError] = useState("");
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [reference, setReference] = useState("");
  const storageKey = `finflow:pending-debit:${userId}`;
  const [pending, setPending] = useState(() => readPending(storageKey));
  const [amount, setAmount] = useState(pending?.amount || "");
  const [debitError, setDebitError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mfaCode,setMfaCode]=useState("");
  const mfaEnabled=useSelector(state=>Boolean(state.auth.user?.mfaEnabled));
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    const controller = new AbortController();
    setWalletError("");
    getWallet(controller.signal).then((data) => {
      if (!controller.signal.aborted) setWallet(data);
    }).catch((err) => {
      if (!controller.signal.aborted) { setWallet(null); setWalletError(errorMessage(err)); }
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setListError("");
    setResult(null);
    getTransactions(filters, page, controller.signal).then((data) => {
      if (!controller.signal.aborted) { setResult(data); setLoading(false); }
    }).catch((err) => {
      if (!controller.signal.aborted) { setListError(errorMessage(err)); setLoading(false); }
    });
    return () => controller.abort();
  }, [filters, page, revision]);

  const refresh = () => setRevision((value) => value + 1);

  function applyFilters(event) {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError("From date cannot be after To date.");
      return;
    }
    if (draft.reference && !/^[a-f0-9-]{1,36}$/i.test(draft.reference.trim())) {
      setFilterError("Enter a valid transaction reference or prefix.");
      return;
    }
    setFilterError(""); setExportError("");
    setPage(1);
    setFilters(cleanFilters({ ...draft, reference: draft.reference.trim() }));
  }

  function resetFilters() {
    setDraft({ ...EMPTY }); setFilters({}); setPage(1); setFilterError(""); setExportError("");
  }

  async function downloadStatement() {
    setExporting(true); setExportError("");
    try {
      const blob = await exportStatement(filters);
      if (mounted.current) saveBlob(blob, "finflow-statement.csv");
    } catch (error) {
      let message = errorMessage(error);
      if (error.response?.data instanceof Blob) {
        try { message = JSON.parse(await error.response.data.text()).message || message; } catch { /* fallback */ }
      }
      if (mounted.current) setExportError(message);
    } finally { if (mounted.current) setExporting(false); }
  }

  function storeRequest(request) {
    try {
      if (request) sessionStorage.setItem(storageKey, JSON.stringify(request));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Retry remains available until page unload. */ }
    if (mounted.current) setPending(request);
  }

  async function handleDebit(event) {
    event.preventDefault();
    if (inFlight.current || !wallet?.simulationEnabled) return;
    const value = amount.trim();
    if (!pending && (!/^(0|[1-9]\d{0,6})(\.\d{1,2})?$/.test(value) ||
      Number(value) < 1 || Number(value) > 50000)) {
      setDebitError("Enter ₹1–₹50,000 with up to two decimal places.");
      return;
    }
    if (!mfaEnabled || !validTotp(mfaCode)) { setDebitError("Enable 2FA and enter a fresh six-digit code."); return; }
    const verification=mfaCode;setMfaCode("");
    inFlight.current = true; setSubmitting(true); setDebitError(""); setNotice("");
    try {
      const request = pending || { amount: value, key: crypto.randomUUID() };
      storeRequest(request);
      const response = await debitTransaction(request.amount, request.key, verification);
      storeRequest(null);
      if (mounted.current) {
        setAmount(""); setPage(1); refresh(); setNotice(response.message);
      }
    } catch (error) {
      // Definite 400/409 errors do not represent a successful commit.
      // For uncertain responses, retain the key and retry the same operation.
      if (!error.authorizationPhase && [400, 409].includes(error.response?.status)) storeRequest(null);
      if (mounted.current) { setDebitError(errorMessage(error)); refresh(); }
    } finally { inFlight.current = false; if (mounted.current) setSubmitting(false); }
  }

  return <section className="ff-tx-page">
    <header className="ff-tx-header">
      <div><h1>Transactions</h1><p>Review wallet activity, view receipts and download statements.</p></div>
      <div className="ff-tx-actions">
        <button className="ff-tx-btn" disabled={loading} onClick={refresh}><RefreshCw size={17}/> Refresh</button>
        <button className="ff-tx-btn primary" onClick={downloadStatement} disabled={exporting || loading}><Download size={18}/>{exporting ? "Exporting…" : "Export CSV"}</button>
      </div>
    </header>
    {exportError && <p className="ff-tx-error" role="alert">{exportError}</p>}
    <div className="ff-tx-summary">
      <article className="ff-tx-balance">
        <div><span>Available balance</span><Wallet size={23}/></div>
        <strong>{wallet ? amountText(wallet.balancePaise) : "—"}</strong>
        <Link to="/wallet">Manage wallet →</Link>
      </article>
      <article className="ff-tx-metric"><span className="ff-tx-symbol credit"><ArrowDownLeft size={21}/></span><div><span>Total credited</span><strong>{wallet ? amountText(wallet.totalCreditedPaise) : "—"}</strong></div></article>
      <article className="ff-tx-metric"><span className="ff-tx-symbol debit"><ArrowUpRight size={21}/></span><div><span>Total debited</span><strong>{wallet ? amountText(wallet.totalDebitedPaise) : "—"}</strong></div></article>
    </div>
    {walletError && <p className="ff-tx-error" role="alert">{walletError}</p>}
    <section className="ff-tx-card ff-tx-spend">
      <div><h2>Simulate a debit</h2><p>Test spending from your demo balance. No real payment or transfer occurs.</p></div>
      {wallet?.simulationEnabled ? <form onSubmit={handleDebit}>
        <label htmlFor="ff-debit-amount">Amount (INR)</label>
        <div className="ff-tx-spend-fields"><input id="ff-debit-amount" inputMode="decimal" placeholder="0.00" maxLength={10} required value={amount} disabled={Boolean(pending) || submitting} onChange={(event) => setAmount(event.target.value)}/>
          <button className="ff-tx-btn primary" disabled={submitting || !mfaEnabled || !validTotp(mfaCode)} type="submit"><ArrowUpRight size={17}/>{submitting ? "Processing…" : pending ? "Retry same debit" : "Debit wallet"}</button></div>
        <MfaTransactionField code={mfaCode} onChange={setMfaCode} disabled={submitting}/>
        {pending && <p className="ff-tx-info" role="status">A debit of ₹{pending.amount} is awaiting confirmation. Retry using the same request.</p>}
        {debitError && <p className="ff-tx-error" role="alert">{debitError}</p>}
        {notice && <p className="ff-tx-success" role="status">{notice}</p>}
      </form> : <p className="ff-tx-info">{wallet ? "Simulated debits are disabled." : "Loading wallet availability…"}</p>}
    </section>
    <section className="ff-tx-card ff-tx-history">
      <header><div><h2>Transaction history</h2><p>Completed transactions · Dates in IST</p></div></header>
      <form className="ff-tx-filters" onSubmit={applyFilters}>
        <label>Reference<input type="search" maxLength={36} placeholder="Search by reference" value={draft.reference} onChange={(e) => setDraft({ ...draft, reference: e.target.value })}/></label>
        <label>Type<select value={draft.direction} onChange={(e) => setDraft({ ...draft, direction: e.target.value })}><option value="">All types</option><option value="CREDIT">Credit</option><option value="DEBIT">Debit</option></select></label>
        <label>From date<input type="date" min="2000-01-01" max="2099-12-31" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })}/></label>
        <label>To date<input type="date" min="2000-01-01" max="2099-12-31" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })}/></label>
        <div className="ff-tx-actions"><button className="ff-tx-btn primary" type="submit"><Search size={16}/> Apply</button><button className="ff-tx-btn" type="button" onClick={resetFilters}>Reset</button></div>
      </form>
      {filterError && <p className="ff-tx-error" role="alert">{filterError}</p>}
      {loading ? <p className="ff-tx-empty" role="status">Loading transactions…</p> :
        listError ? <div className="ff-tx-empty" role="alert"><p>{listError}</p><button className="ff-tx-btn" onClick={refresh}>Retry</button></div> :
        !result?.data.length ? <div className="ff-tx-empty"><Receipt size={33}/><h3>No transactions found</h3><p>Change your filters or add simulated funds in Wallet.</p></div> :
        <div className="ff-tx-table-wrap"><table className="ff-tx-table">
          <thead><tr><th scope="col">Transaction</th><th scope="col">Date & time</th><th scope="col">Amount</th><th scope="col">Balance after</th><th scope="col">Status</th><th scope="col">Receipt</th></tr></thead>
          <tbody>{result.data.map((entry) => {
            const credit = entry.direction === "CREDIT";
            return <tr key={entry.reference}>
              <td data-label="Transaction"><div className="ff-tx-cell-name"><span className={`ff-tx-symbol ${credit ? "credit" : "debit"}`}>{credit ? <ArrowDownLeft size={19}/> : <ArrowUpRight size={19}/>}</span>
                <div><strong>{sourceLabel(entry)}</strong><small title={entry.reference}>{entry.reference.slice(0, 12)}…</small></div></div></td>
              <td data-label="Date & time">{dateText(entry.createdAt)}</td>
              <td data-label="Amount"><strong className={credit ? "ff-credit" : "ff-debit"}>{credit ? "+" : "−"}{amountText(entry.amountPaise)}</strong></td>
              <td data-label="Balance after">{amountText(entry.balanceAfterPaise)}</td>
              <td data-label="Status"><span className="ff-tx-status">Successful</span></td>
              <td data-label="Receipt"><button className="ff-tx-btn small" onClick={() => setReference(entry.reference)} aria-label={`View receipt ${entry.reference}`}>View <Receipt size={16}/></button></td>
            </tr>;
          })}</tbody>
        </table></div>}
      <footer className="ff-tx-pagination"><span>Page {page} · {result?.data.length || 0} displayed</span><div className="ff-tx-actions">
        <button className="ff-tx-btn small" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={17}/> Previous</button>
        <button className="ff-tx-btn small" disabled={loading || !result?.pagination.hasNextPage || page >= 10000} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight size={17}/></button>
      </div></footer>
    </section>
    {reference && <ReceiptDialog key={reference} reference={reference} close={() => setReference("")}/>}
  </section>;
}

export default function TransactionsPage() {
  const userId = useSelector((state) => state.auth.user?.id);
  return userId ? <TransactionScreen key={userId} userId={userId}/> : null;
}

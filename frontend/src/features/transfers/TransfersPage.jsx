import MfaTransactionField from "../mfa/MfaTransactionField";
import { validTotp } from "../mfa/mfaUiCore";
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  Wallet, Send, Search, Users, ChevronLeft, ChevronRight, ArrowDownLeft, ArrowUpRight,
  RefreshCw, Receipt, X, Download, ShieldCheck,
} from "lucide-react";
import { getWallet } from "../wallet/walletService";
import { getBeneficiaries } from "../beneficiaries/beneficiaryService";
import { getTransfers, getTransfer, getTransferByKey, submitTransfer } from "./transferService";
import "./transfers.css";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const formatMoney = value => money.format(value / 100);
const formatDate = value => new Date(value).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
}) + " IST";
const errorText = err => err.response?.data?.message || err.message || "Unable to complete the request.";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const initial = text => [...text.trim()][0]?.toUpperCase() || "?";

function toPaise(input) {
  const value = input.trim();
  if (!/^(0|[1-9]\d{0,6})(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return paise >= 100 && paise <= 5000000 ? paise : null;
}

function loadPending(storageKey) {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey));
    return value && uuid.test(value.beneficiaryId) && uuid.test(value.key) &&
      typeof value.amount === "string" && toPaise(value.amount) !== null &&
      typeof value.nickname === "string" ? value : null;
  } catch { return null; }
}

function ReceiptDialog({ reference, close }) {
  const node = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const dialog = node.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    getTransfer(reference, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(err => {
      if (!controller.signal.aborted) setError(errorText(err));
    });
    return () => controller.abort();
  }, [reference]);
  const fields = data ? [
    ["Transfer reference", data.reference], ["Direction", data.direction],
    ["Counterparty", data.counterparty], ...(data.recipientEmail ? [["Saved recipient email", data.recipientEmail]] : []),
    ["Amount", formatMoney(data.amountPaise)], ["Your balance after", formatMoney(data.balanceAfterPaise)],
    ["Your ledger reference", data.ledgerReference], ["Date & time", formatDate(data.createdAt)], ["Status", data.status],
  ] : [];
  function downloadReceipt() {
    const content = ["FinFlow — simulated transfer receipt", ...fields.map(([k, v]) => k + ": " + v),
      "Demo funds only; not a real payment receipt."].join("\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `finflow-transfer-${data.reference}.txt`;
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <dialog ref={node} className="ff-transfer-dialog" aria-labelledby="ff-transfer-receipt-title" onCancel={e => { e.preventDefault(); close(); }}>
    <header><div><h2 id="ff-transfer-receipt-title">Transfer receipt</h2><p>Simulated FinFlow transfer</p></div>
      <button type="button" className="ff-transfer-icon-btn" aria-label="Close receipt" onClick={close}><X size={21}/></button></header>
    {error ? <p className="ff-transfer-error" role="alert">{error}</p> : !data ? <p role="status">Loading receipt…</p> : <>
      <div className="ff-transfer-receipt-total"><span>{data.direction === "SENT" ? "Amount sent" : "Amount received"}</span>
        <strong>{formatMoney(data.amountPaise)}</strong><span className="ff-transfer-success-tag">Successful</span></div>
      <dl>{fields.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <p className="ff-transfer-help">No real payment has been made.</p>
      <button className="ff-transfer-btn primary" onClick={downloadReceipt}><Download size={17}/> Download receipt</button>
    </>}
  </dialog>;
}

function TransferScreen({ userId }) {
  const storageKey = `finflow:pending-transfer:${userId}`;
  const [pending, setPending] = useState(() => loadPending(storageKey));
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState(pending?.amount || "");
  const [review, setReview] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [walletError, setWalletError] = useState("");
  const [walletLoading, setWalletLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [benefPage, setBenefPage] = useState(1);
  const [benef, setBenef] = useState(null);
  const [benefLoading, setBenefLoading] = useState(true);
  const [benefError, setBenefError] = useState("");

  const [direction, setDirection] = useState("");
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [mfaCode,setMfaCode]=useState("");
  const mfaEnabled=useSelector(state=>Boolean(state.auth.user?.mfaEnabled));
  const [submitError, setSubmitError] = useState("");
  const [notice, setNotice] = useState("");
  const [receipt, setReceipt] = useState("");
  const lock = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const refresh = () => setRevision(v => v + 1);

  useEffect(() => {
    const controller = new AbortController();
    setWalletLoading(true); setWalletError("");
    getWallet(controller.signal).then(data => {
      if (!controller.signal.aborted) { setWallet(data); setWalletLoading(false); }
    }).catch(err => {
      if (!controller.signal.aborted) { setWallet(null); setWalletLoading(false); setWalletError(errorText(err)); }
    });
    return () => controller.abort();
  }, [revision]);
  useEffect(() => {
    const controller = new AbortController();
    setBenefLoading(true); setBenef(null); setBenefError("");
    getBeneficiaries({ search, page: benefPage, limit: 6 }, controller.signal).then(data => {
      if (!controller.signal.aborted) { setBenef(data); setBenefLoading(false); }
    }).catch(err => {
      if (!controller.signal.aborted) { setBenefError(errorText(err)); setBenefLoading(false); }
    });
    return () => controller.abort();
  }, [search, benefPage, revision]);
  useEffect(() => {
    const controller = new AbortController();
    setHistoryLoading(true); setHistory(null); setHistoryError("");
    getTransfers({ direction, page, limit: 10 }, controller.signal).then(data => {
      if (!controller.signal.aborted) { setHistory(data); setHistoryLoading(false); }
    }).catch(err => {
      if (!controller.signal.aborted) { setHistoryError(errorText(err)); setHistoryLoading(false); }
    });
    return () => controller.abort();
  }, [direction, page, revision]);

  function persist(request) {
    try {
      if (request) sessionStorage.setItem(storageKey, JSON.stringify(request));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Memory state is still valid for this mounted page. */ }
    if (mounted.current) setPending(request);
  }

  const busy = Boolean(review || pending || submitting);
  function prepare(event) {
    event.preventDefault();
    if (busy || !wallet?.simulationEnabled || walletLoading) return;
    setSubmitError(""); setNotice("");
    const paise = toPaise(amount);
    if (!selected) return setSubmitError("Select a beneficiary first.");
    if (paise === null) return setSubmitError("Enter ₹1–₹50,000 with up to two decimal places.");
    if (paise > wallet.balancePaise) return setSubmitError("Insufficient wallet balance.");
    setReview({ beneficiaryId: selected.id, nickname: selected.nickname, email: selected.email, amount: amount.trim(), paise });
  }

  function complete(transfer, message) {
    persist(null);
    if (mounted.current) {
      setReview(null); setSelected(null); setAmount(""); setSubmitError("");
      setNotice(message); setDirection(""); setPage(1); refresh(); setReceipt(transfer.reference);
    }
  }

  async function send() {
    if (lock.current || (!pending && !review) || !wallet?.simulationEnabled) return;
    if (!mfaEnabled || !validTotp(mfaCode)) { setSubmitError("Enable 2FA and enter a fresh six-digit code."); return; }
    const verification=mfaCode;setMfaCode("");
    lock.current = true; setSubmitting(true); setSubmitError(""); setNotice("");
    let request;
    try {
      request = pending || { beneficiaryId: review.beneficiaryId, amount: review.amount,
        nickname: review.nickname, email: review.email, key: crypto.randomUUID() };
      // Persist before the network request. Keep the exact amount/beneficiary/UUID on uncertainty.
      persist(request);
      setReview(null);
      const response = await submitTransfer(request, verification);
      complete(response.transfer, response.replayed ? "Transfer already processed — no second debit." : "Transfer completed successfully.");
    } catch (err) {
      if (request && !err.authorizationPhase && [400, 404, 409].includes(err.response?.status)) persist(null);
      if (mounted.current) { setReview(null); setSubmitError(errorText(err)); refresh(); }
    } finally { lock.current = false; if (mounted.current) setSubmitting(false); }
  }

  async function checkStatus() {
    if (!pending || lock.current) return;
    lock.current = true; setSubmitting(true); setSubmitError("");
    try {
      const result = await getTransferByKey(pending.key);
      complete(result, "Transfer confirmed successfully.");
    } catch (err) {
      if (mounted.current) setSubmitError(err.response?.status === 404
        ? "No committed transfer found yet. Retry the same transfer; do not create a new one."
        : errorText(err));
    } finally { lock.current = false; if (mounted.current) setSubmitting(false); }
  }

  return <section className="ff-transfer-page">
    <header className="ff-transfer-heading"><div><h1>Send money</h1><p>Transfer simulated INR between FinFlow wallets.</p></div>
      <button className="ff-transfer-btn" onClick={refresh} disabled={walletLoading || submitting}><RefreshCw size={17}/> Refresh</button></header>

    <div className="ff-transfer-top">
      <article className="ff-transfer-balance"><div><span>Available balance</span><Wallet size={24}/></div>
        <strong>{wallet ? formatMoney(wallet.balancePaise) : "—"}</strong>
        <Link to="/wallet">Manage wallet →</Link></article>
      <article className="ff-transfer-note"><span className="ff-transfer-symbol credit"><ShieldCheck size={24}/></span>
        <div><h2>Demo wallet transfer</h2><p>Only simulated funds are moved. A successful transfer records both wallet entries together.</p></div></article>
    </div>
    {walletError && <p role="alert" className="ff-transfer-error">{walletError}</p>}
    {notice && <p className="ff-transfer-success" role="status">{notice}</p>}

    <div className="ff-transfer-workspace">
      <section className="ff-transfer-card">
        <header className="ff-transfer-section-header"><div><h2>Choose a recipient</h2><p>From your saved beneficiaries</p></div>
          <Link className="ff-transfer-link" to="/beneficiaries"><Users size={16}/> Manage</Link></header>
        <form className="ff-transfer-search" onSubmit={e => { e.preventDefault(); setSearch(searchInput.trim()); setBenefPage(1); }}>
          <label className="ff-transfer-sr-only" htmlFor="ff-transfer-search">Search beneficiaries</label>
          <div><Search size={17}/><input id="ff-transfer-search" type="search" value={searchInput} placeholder="Search nickname or email" maxLength={100} onChange={e => setSearchInput(e.target.value)} disabled={busy}/></div>
          <button className="ff-transfer-btn" type="submit" disabled={busy}>Search</button>
        </form>
        {benefLoading ? <p className="ff-transfer-empty" role="status">Loading beneficiaries…</p> :
          benefError ? <p className="ff-transfer-error" role="alert">{benefError}</p> :
          !benef?.data.length ? <div className="ff-transfer-empty"><Users size={28}/><p>No beneficiaries found.</p><Link to="/beneficiaries">Add or manage contacts</Link></div> :
          <div className="ff-transfer-contacts">
            {benef.data.map(entry => <button type="button" key={entry.id}
              className={`ff-transfer-contact ${selected?.id === entry.id ? "selected" : ""}`}
              aria-pressed={selected?.id === entry.id} disabled={busy} onClick={() => { setSelected(entry); setSubmitError(""); }}>
              <span className="ff-transfer-avatar">{initial(entry.nickname)}</span>
              <span className="ff-transfer-contact-text"><strong>{entry.nickname}</strong><small>{entry.email}</small></span>
              <span className="ff-transfer-radio" aria-hidden="true"/>
            </button>)}
          </div>}
        <footer className="ff-transfer-pagination"><span>Page {benefPage}</span><div className="ff-transfer-actions">
          <button className="ff-transfer-btn small" disabled={busy || benefLoading || benefPage <= 1} onClick={() => setBenefPage(v => v - 1)}><ChevronLeft size={16}/> Previous</button>
          <button className="ff-transfer-btn small" disabled={busy || benefLoading || !benef?.pagination.hasNextPage || benefPage >= 10000} onClick={() => setBenefPage(v => v + 1)}>Next <ChevronRight size={16}/></button>
        </div></footer>
      </section>

      <section className="ff-transfer-card ff-transfer-compose">
        <h2>Transfer details</h2>
        <p>Amount in INR · ₹1 to ₹50,000 per transfer</p>
        <form onSubmit={prepare}>
          <label>Recipient</label>
          <div className="ff-transfer-selected">{pending?.nickname || selected?.nickname || "Select a beneficiary"}{selected?.email && !pending && <small>{selected.email}</small>}</div>
          <label htmlFor="ff-transfer-amount">Amount</label>
          <div className="ff-transfer-amount"><span>₹</span><input id="ff-transfer-amount" type="text" inputMode="decimal" maxLength={10}
            value={amount} required placeholder="0.00" disabled={busy} onChange={e => setAmount(e.target.value)}/></div>
          {(pending || review) && <MfaTransactionField code={mfaCode} onChange={setMfaCode} disabled={submitting}/>}
          {pending ? <div className="ff-transfer-review" role="status">
            <h3>Awaiting confirmation</h3><p>A previous transfer of ₹{pending.amount} to {pending.nickname} may already have completed. Check its status or retry with the same key.</p>
            <button type="button" className="ff-transfer-btn primary" onClick={checkStatus} disabled={submitting}>{submitting ? "Checking…" : "Check transfer status"}</button>
            <button type="button" className="ff-transfer-btn" onClick={send} disabled={submitting || !wallet?.simulationEnabled || !mfaEnabled || !validTotp(mfaCode)}>Retry same transfer</button>
          </div> : review ? <div className="ff-transfer-review">
            <h3>Review your transfer</h3><dl><div><dt>To</dt><dd>{review.nickname}</dd></div><div><dt>Email</dt><dd>{review.email}</dd></div><div><dt>Amount</dt><dd>{formatMoney(review.paise)}</dd></div></dl>
            <button type="button" className="ff-transfer-btn primary" onClick={send} disabled={submitting || !wallet?.simulationEnabled || !mfaEnabled || !validTotp(mfaCode)}><Send size={17}/> Confirm transfer</button>
            <button type="button" className="ff-transfer-btn" onClick={() => setReview(null)} disabled={submitting}>Back to edit</button>
          </div> : <button type="submit" className="ff-transfer-btn primary" disabled={walletLoading || submitting || !wallet?.simulationEnabled}><Send size={17}/> Review transfer</button>}
          {!walletLoading && wallet && !wallet.simulationEnabled && <p className="ff-transfer-help">Demo transfers are disabled outside development and testing.</p>}
          {submitError && <p className="ff-transfer-error" role="alert">{submitError}</p>}
        </form>
      </section>
    </div>

    <section className="ff-transfer-card">
      <header className="ff-transfer-section-header"><div><h2>Transfer history</h2><p>Sent and received · Successful transfers only</p></div>
        <label className="ff-transfer-direction"><span>Direction</span><select value={direction} disabled={submitting} onChange={e => { setDirection(e.target.value); setPage(1); }}><option value="">All transfers</option><option value="SENT">Sent</option><option value="RECEIVED">Received</option></select></label></header>
      {historyLoading ? <p role="status" className="ff-transfer-empty">Loading transfers…</p> :
        historyError ? <p role="alert" className="ff-transfer-error">{historyError}</p> :
        !history?.data.length ? <div className="ff-transfer-empty"><Receipt size={30}/><p>No transfers found</p></div> :
        <ul className="ff-transfer-history">{history.data.map(entry => <li key={entry.reference}>
          <span className={`ff-transfer-symbol ${entry.direction === "SENT" ? "debit" : "credit"}`}>{entry.direction === "SENT" ? <ArrowUpRight size={21}/> : <ArrowDownLeft size={21}/>}</span>
          <div className="ff-transfer-history-name"><strong>{entry.direction === "SENT" ? "Sent to " : "Received from "}{entry.counterparty}</strong><span>{formatDate(entry.createdAt)}</span><small title={entry.reference}>Ref: {entry.reference.slice(0, 12)}…</small></div>
          <div className="ff-transfer-history-value"><strong className={entry.direction === "RECEIVED" ? "ff-transfer-green" : ""}>{entry.direction === "SENT" ? "−" : "+"}{formatMoney(entry.amountPaise)}</strong><span className="ff-transfer-success-tag">Successful</span></div>
          <button className="ff-transfer-btn small" onClick={() => setReceipt(entry.reference)} aria-label={`View receipt ${entry.reference}`}><Receipt size={16}/> Receipt</button>
        </li>)}</ul>}
      <footer className="ff-transfer-pagination"><span>Page {page} · {history?.data.length || 0} displayed</span><div className="ff-transfer-actions">
        <button className="ff-transfer-btn small" disabled={historyLoading || page <= 1} onClick={() => setPage(v => v - 1)}><ChevronLeft size={16}/> Previous</button>
        <button className="ff-transfer-btn small" disabled={historyLoading || !history?.pagination.hasNextPage || page >= 10000} onClick={() => setPage(v => v + 1)}>Next <ChevronRight size={16}/></button>
      </div></footer>
    </section>
    {receipt && <ReceiptDialog key={receipt} reference={receipt} close={() => setReceipt("")}/>}
  </section>;
}

export default function TransfersPage() {
  const userId = useSelector(state => state.auth.user?.id);
  return userId ? <TransferScreen key={userId} userId={userId}/> : null;
}

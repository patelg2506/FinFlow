import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Users, UserPlus, Search, RefreshCw, Mail, Pencil, Trash2, X, ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import {
  getBeneficiaries, addBeneficiary, updateBeneficiary, deleteBeneficiary,
} from "./beneficiaryService";
import "./beneficiaries.css";

const errorMessage = error => error.response?.data?.message || error.message || "Unable to complete the request.";
const initials = name => name.trim().split(/\s+/u).slice(0, 2).map(word => [...word][0]).join("").toUpperCase();
const dateText = value => new Date(value).toLocaleDateString("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
});

function BeneficiaryDialog({ mode, entry, close, onSuccess }) {
  const ref = useRef(null);
  const lock = useRef(false);
  const mounted = useRef(false);
  const [nickname, setNickname] = useState(entry?.nickname || "");
  const [email, setEmail] = useState(entry?.email || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const deleting = mode === "delete";
  const editing = mode === "edit";

  useEffect(() => {
    const node = ref.current;
    mounted.current = true;
    node.showModal();
    return () => { mounted.current = false; if (node.open) node.close(); };
  }, []);

  function cancel() {
    if (!lock.current) close();
  }

  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    setError("");
    const name = nickname.trim();
    const address = email.trim().toLowerCase();
    if (!deleting && ([...name].length < 2 || [...name].length > 60)) {
      return setError("Nickname must contain 2–60 characters.");
    }
    if (!editing && !deleting && (!/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(address) || address.length > 254)) {
      return setError("Enter the recipient's registered FinFlow email.");
    }
    lock.current = true;
    setSaving(true);
    try {
      const response = deleting
        ? await deleteBeneficiary(entry.id)
        : editing
          ? await updateBeneficiary(entry.id, name)
          : await addBeneficiary({ email: address, nickname: name });
      if (mounted.current) onSuccess(response.message, mode);
    } catch (err) {
      if (mounted.current) setError(errorMessage(err));
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <dialog ref={ref} className="ff-benef-dialog" aria-labelledby="ff-benef-dialog-title"
      onCancel={event => { event.preventDefault(); cancel(); }}>
      <form onSubmit={submit} className="ff-benef-dialog-form">
        <header>
          <div className="ff-benef-dialog-head">
            <span className={`ff-benef-dialog-icon ${deleting ? "danger" : ""}`}>
              {deleting ? <Trash2 size={23}/> : editing ? <Pencil size={23}/> : <UserPlus size={23}/>}
            </span>
            <div><h2 id="ff-benef-dialog-title">{deleting ? "Remove beneficiary?" : editing ? "Edit nickname" : "Add beneficiary"}</h2>
              <p>{deleting ? "Remove this saved recipient from your list." : editing ? "Update how this recipient appears in your list." : "Save a registered FinFlow user for future transfers."}</p></div>
          </div>
          <button type="button" className="ff-benef-icon-button" aria-label="Close dialog" onClick={cancel} disabled={saving}><X size={20}/></button>
        </header>
        {deleting ? <div className="ff-benef-confirm"><strong>{entry.nickname}</strong><span>{entry.email}</span>
          <p>This removes the saved contact only. It does not delete their FinFlow account or alter wallet balances.</p></div> : <>
          <label htmlFor="ff-benef-nickname">Nickname <input id="ff-benef-nickname" placeholder="e.g. Priya" value={nickname} onChange={e => setNickname(e.target.value)} required maxLength={60} disabled={saving} autoComplete="off"/></label>
          <label htmlFor="ff-benef-email">Registered email
            <input id="ff-benef-email" type="email" placeholder="name@example.com" value={email}
              onChange={e => setEmail(e.target.value)} required maxLength={254} disabled={saving} readOnly={editing}
              autoComplete="off"/>
          </label>
          <p className="ff-benef-help">{editing ? "Recipient email is fixed. To change the recipient, remove and add a new contact." : "The recipient must have an active FinFlow account. Use the exact email shared by them."}</p>
        </>}
        {error && <p className="ff-benef-error" role="alert">{error}</p>}
        <footer className="ff-benef-actions">
          <button type="button" className="ff-benef-btn" onClick={cancel} disabled={saving}>Cancel</button>
          <button type="submit" className={`ff-benef-btn ${deleting ? "danger" : "primary"}`} disabled={saving}>
            {saving ? "Saving…" : deleting ? "Remove beneficiary" : editing ? "Save changes" : "Add beneficiary"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

function BeneficiaryScreen() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null);

  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setResult(null); setError("");
    getBeneficiaries({ search, page, limit: 12 }, controller.signal).then(data => {
      if (!controller.signal.aborted) { setResult(data); setLoading(false); }
    }).catch(err => {
      if (!controller.signal.aborted) { setError(errorMessage(err)); setLoading(false); }
    });
    return () => controller.abort();
  }, [search, page, revision]);

  function applySearch(event) {
    event.preventDefault();
    setPage(1); setSearch(searchInput.trim());
  }

  function saved(message, mode) {
    setDialog(null); setNotice(message);
    if (mode === "add") {
      setSearch(""); setSearchInput(""); setPage(1);
    } else if (mode === "delete" && page > 1 && result?.data.length === 1) {
      setPage(value => value - 1);
    }
    refresh();
  }

  return <section className="ff-benef-page">
    <header className="ff-benef-page-header">
      <div><h1>Beneficiaries</h1><p>Manage the FinFlow contacts you plan to send money to.</p></div>
      <button type="button" className="ff-benef-btn primary" onClick={() => setDialog({ mode: "add" })}><UserPlus size={18}/> Add beneficiary</button>
    </header>
    <section className="ff-benef-banner">
      <span className="ff-benef-banner-icon"><ShieldCheck size={26}/></span>
      <div><h2>Your saved recipients</h2>
        <p>Add an active FinFlow user by email. Saving a beneficiary does not send money or permanently verify their account.</p></div>
    </section>
    {notice && <div className="ff-benef-toast" role="status"><span>{notice}</span><button className="ff-benef-icon-button" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={17}/></button></div>}
    <section className="ff-benef-panel" aria-busy={loading}>
      <header className="ff-benef-panel-header">
        <div><h2>Contacts</h2><p>{search ? `Results for “${search}”` : "Your personal beneficiary list"}</p></div>
        <button className="ff-benef-btn" onClick={refresh} disabled={loading}><RefreshCw size={16}/> Refresh</button>
      </header>
      <form className="ff-benef-search" onSubmit={applySearch}>
        <label htmlFor="ff-benef-search" className="ff-benef-sr-only">Search by nickname or email</label>
        <div className="ff-benef-search-field"><Search size={18}/><input id="ff-benef-search" type="search" placeholder="Search by nickname or email" value={searchInput} maxLength={100} onChange={event => setSearchInput(event.target.value)}/></div>
        <button type="submit" className="ff-benef-btn primary">Search</button>
        {(search || searchInput) && <button type="button" className="ff-benef-btn" onClick={() => { setSearchInput(""); setSearch(""); setPage(1); }}>Clear</button>}
      </form>
      {loading ? <div className="ff-benef-empty" role="status"><RefreshCw size={30} className="ff-benef-spin"/><p>Loading beneficiaries…</p></div> :
      error ? <div className="ff-benef-empty" role="alert"><p className="ff-benef-error">{error}</p><button className="ff-benef-btn" onClick={refresh}>Try again</button></div> :
      !result?.data.length ? <div className="ff-benef-empty">
        <span className="ff-benef-empty-icon"><Users size={32}/></span><h3>{search ? "No matching beneficiaries" : "No beneficiaries on this page"}</h3>
        <p>{search ? "Try a different nickname or email address." : "Save a FinFlow user to prepare for wallet-to-wallet transfers."}</p>
        {!search && page === 1 && <button className="ff-benef-btn primary" onClick={() => setDialog({ mode: "add" })}><UserPlus size={17}/> Add beneficiary</button>}
      </div> :
      <div className="ff-benef-grid">
        {result.data.map(entry => (
          <article className="ff-benef-contact" key={entry.id}>
            <div className="ff-benef-contact-top">
              <div className="ff-benef-avatar" aria-hidden="true">{initials(entry.nickname)}</div>
              <div className="ff-benef-name"><h3>{entry.nickname}</h3><span>FinFlow recipient</span></div>
            </div>
            <div className="ff-benef-email"><Mail size={16}/><span>{entry.email}</span></div>
            <div className="ff-benef-added">Added {dateText(entry.createdAt)}</div>
            <div className="ff-benef-contact-actions">
              <button className="ff-benef-btn small" onClick={() => setDialog({ mode: "edit", entry })} aria-label={`Edit ${entry.nickname}`}><Pencil size={15}/> Edit</button>
              <button className="ff-benef-btn small remove" onClick={() => setDialog({ mode: "delete", entry })} aria-label={`Remove ${entry.nickname}`}><Trash2 size={15}/> Remove</button>
            </div>
          </article>
        ))}
      </div>}
      <footer className="ff-benef-pagination">
        <span>Page {page} · {result?.data.length || 0} displayed</span>
        <div className="ff-benef-actions">
          <button className="ff-benef-btn small" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={16}/> Previous</button>
          <button className="ff-benef-btn small" disabled={loading || !result?.pagination.hasNextPage || page >= 10000} onClick={() => setPage(value => value + 1)}>Next <ChevronRight size={16}/></button>
        </div>
      </footer>
    </section>
    {dialog && <BeneficiaryDialog mode={dialog.mode} entry={dialog.entry} close={() => setDialog(null)} onSuccess={saved}/>}
  </section>;
}

export default function BeneficiariesPage() {
  const userId = useSelector(state => state.auth.user?.id);
  return userId ? <BeneficiaryScreen key={userId}/> : null;
}

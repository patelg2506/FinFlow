import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useQuery } from "@apollo/client/react";
import { Wallet, ArrowDownLeft, ArrowUpRight, Users, RefreshCw, Receipt, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { store } from "../../app/store";
import { createFinanceApolloClient } from "../../graphql/financeClient";
import { WALLET_QUERY, TRANSACTIONS_QUERY, BENEFICIARIES_QUERY, TRANSFERS_QUERY,
  TRANSACTION_DETAIL_QUERY, BENEFICIARY_DETAIL_QUERY, TRANSFER_DETAIL_QUERY } from "../../graphql/financeQueries";
import "./financialGraphQL.css";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const formatMoney = value => money.format(value / 100);
const formatDate = value => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const sources = { DEMO_TOPUP: "Wallet top-up", DEMO_SPEND: "Simulated spend", WALLET_TRANSFER: "Wallet transfer" };
const errorText = error => error?.graphQLErrors?.[0]?.message || error?.errors?.[0]?.message ||
  error?.networkError?.result?.message || error?.message || "Unable to load data.";
const EMPTY = { direction: "", reference: "", from: "", to: "", search: "" };
const definitions = {
  transactions: { label: "Transactions", query: TRANSACTIONS_QUERY, field: "myTransactions", detail: TRANSACTION_DETAIL_QUERY, detailField: "myTransaction" },
  beneficiaries: { label: "Beneficiaries", query: BENEFICIARIES_QUERY, field: "myBeneficiaries", detail: BENEFICIARY_DETAIL_QUERY, detailField: "myBeneficiary" },
  transfers: { label: "Transfers", query: TRANSFERS_QUERY, field: "myTransfers", detail: TRANSFER_DETAIL_QUERY, detailField: "myTransfer" },
};

function detailFields(tab, entry) {
  if (tab === "beneficiaries") return [["Nickname", entry.nickname], ["Saved email", entry.email], ["Beneficiary ID", entry.id], ["Added", formatDate(entry.createdAt)], ["Updated", formatDate(entry.updatedAt)]];
  return [
    ["Reference", entry.reference], ["Direction", entry.direction],
    ...(tab === "transactions" ? [["Source", sources[entry.source] || entry.source]] :
      [["Counterparty", entry.counterparty], ...(entry.recipientEmail ? [["Saved recipient email", entry.recipientEmail]] : []), ["Your ledger reference", entry.ledgerReference]]),
    ["Amount", formatMoney(entry.amountPaise)], ["Balance after", formatMoney(entry.balanceAfterPaise)],
    ["Status", entry.status], ["Date & time (IST)", formatDate(entry.createdAt)],
  ];
}

function DetailsDialog({ tab, id, client, close }) {
  const ref = useRef(null);
  const def = definitions[tab];
  const { data, loading, error } = useQuery(def.detail, { client, variables: { id }, fetchPolicy: "no-cache" });
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  const entry = data?.[def.detailField];
  return <dialog ref={ref} className="ff-gql-dialog" aria-labelledby="ff-gql-details-title" onCancel={e => { e.preventDefault(); close(); }}>
    <header><div><h2 id="ff-gql-details-title">{tab === "beneficiaries" ? "Beneficiary details" : tab === "transfers" ? "Transfer details" : "Transaction details"}</h2><p>Retrieved using GraphQL</p></div>
      <button type="button" className="ff-gql-icon" aria-label="Close details" onClick={close}><X size={20}/></button></header>
    {loading ? <p role="status">Loading details…</p> : error ? <p className="ff-gql-error" role="alert">{errorText(error)}</p> :
      entry ? <dl>{detailFields(tab, entry).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl> : <p>No record found.</p>}
  </dialog>;
}

function FinancialScreen({ userId }) {
  const [client] = useState(() => createFinanceApolloClient(userId, () => store.getState().auth.user?.id));
  const [tab, setTab] = useState("transactions");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState({ ...EMPTY });
  const [filters, setFilters] = useState({ ...EMPTY });
  const [filterError, setFilterError] = useState("");
  const [detail, setDetail] = useState(null);
  const def = definitions[tab];
  const walletQuery = useQuery(WALLET_QUERY, { client });
  const vars = { page, limit: 10 };
  if (tab === "transactions") Object.assign(vars, { direction: filters.direction || null, reference: filters.reference || null, from: filters.from || null, to: filters.to || null });
  if (tab === "beneficiaries") Object.assign(vars, { search: filters.search || null });
  if (tab === "transfers") Object.assign(vars, { direction: filters.direction || null });
  const listQuery = useQuery(def.query, { client, variables: vars });
  const wallet = walletQuery.data?.myWallet;
  const result = listQuery.data?.[def.field];
  const loading = walletQuery.loading || listQuery.loading;

  function reset(nextTab) {
    setTab(nextTab); setPage(1); setDraft({ ...EMPTY }); setFilters({ ...EMPTY }); setFilterError("");
  }

  function apply(event) {
    event.preventDefault();
    if (tab === "transactions") {
      if (draft.from && draft.to && draft.from > draft.to) return setFilterError("From date cannot be after To date.");
      if (draft.reference.trim() && !/^[a-f0-9-]{1,36}$/i.test(draft.reference.trim())) return setFilterError("Enter a valid transaction reference or prefix.");
    }
    setFilterError(""); setPage(1); setFilters({ ...draft, reference: draft.reference.trim(), search: draft.search.trim() });
  }

  function refresh() {
    // Refetch promises may reject; Apollo exposes the error in hook state.
    void Promise.allSettled([walletQuery.refetch(), listQuery.refetch()]);
  }

  return <section className="ff-gql-page">
    <header className="ff-gql-header">
      <div><h1>Financial overview</h1><p>Wallet, ledger, contacts and transfers read through GraphQL.</p></div>
      <button className="ff-gql-btn" disabled={loading} onClick={refresh}><RefreshCw size={17}/> Refresh</button>
    </header>
    {walletQuery.error && <p className="ff-gql-error" role="alert">{errorText(walletQuery.error)}</p>}
    <div className="ff-gql-summary" aria-busy={walletQuery.loading}>
      <article className="ff-gql-balance"><div><span>Available balance</span><Wallet size={24}/></div><strong>{wallet ? formatMoney(wallet.balancePaise) : "—"}</strong><Link to="/wallet">Manage wallet →</Link></article>
      <article className="ff-gql-stat"><span className="ff-gql-symbol credit"><ArrowDownLeft size={20}/></span><div><span>Total credited</span><strong>{wallet ? formatMoney(wallet.totalCreditedPaise) : "—"}</strong></div></article>
      <article className="ff-gql-stat"><span className="ff-gql-symbol debit"><ArrowUpRight size={20}/></span><div><span>Total debited</span><strong>{wallet ? formatMoney(wallet.totalDebitedPaise) : "—"}</strong></div></article>
      <article className="ff-gql-stat"><span className="ff-gql-symbol neutral"><Receipt size={20}/></span><div><span>Ledger entries</span><strong>{wallet ? wallet.transactionCount.toLocaleString("en-IN") : "—"}</strong></div></article>
    </div>

    <section className="ff-gql-card">
      <header className="ff-gql-card-header"><div><h2>Account activity</h2><p>Read-only GraphQL queries · Dates in IST</p></div>
        <Link to={tab === "transactions" ? "/transactions" : tab === "beneficiaries" ? "/beneficiaries" : "/transfers"}>Open {def.label.toLowerCase()} →</Link></header>
      <nav className="ff-gql-tabs" aria-label="Financial data sets">
        {Object.entries(definitions).map(([key, value]) => <button className={tab === key ? "active" : ""} aria-pressed={tab === key} key={key} onClick={() => reset(key)}>{value.label}</button>)}
      </nav>
      <form className="ff-gql-filters" onSubmit={apply}>
        {tab !== "beneficiaries" && <label>Direction<select value={draft.direction} onChange={e => setDraft({ ...draft, direction: e.target.value })}>
          <option value="">All types</option>{(tab === "transactions" ? ["CREDIT", "DEBIT"] : ["SENT", "RECEIVED"]).map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
        {tab === "transactions" && <>
          <label>Reference<input type="search" placeholder="Reference prefix" maxLength={36} value={draft.reference} onChange={e => setDraft({ ...draft, reference: e.target.value })}/></label>
          <label>From<input type="date" min="2000-01-01" max="2099-12-31" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })}/></label>
          <label>To<input type="date" min="2000-01-01" max="2099-12-31" value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })}/></label>
        </>}
        {tab === "beneficiaries" && <label>Search<input type="search" placeholder="Nickname or email" maxLength={100} value={draft.search} onChange={e => setDraft({ ...draft, search: e.target.value })}/></label>}
        <div className="ff-gql-actions"><button type="submit" className="ff-gql-btn primary"><Search size={16}/> Apply</button><button type="button" className="ff-gql-btn" onClick={() => reset(tab)}>Reset</button></div>
      </form>
      {filterError && <p className="ff-gql-error" role="alert">{filterError}</p>}
      {listQuery.loading ? <div className="ff-gql-empty" role="status">Loading {def.label.toLowerCase()}…</div> :
        listQuery.error ? <div className="ff-gql-empty"><p className="ff-gql-error" role="alert">{errorText(listQuery.error)}</p><button className="ff-gql-btn" onClick={() => { void listQuery.refetch().catch(() => {}); }}>Retry</button></div> :
        !result?.items.length ? <div className="ff-gql-empty"><Receipt size={31}/><h3>No {def.label.toLowerCase()} found</h3><p>Try another filter or manage your wallet activity.</p></div> :
        <ul className="ff-gql-list">{result.items.map(entry => {
          const contact = tab === "beneficiaries";
          const incoming = entry.direction === "CREDIT" || entry.direction === "RECEIVED";
          const name = contact ? entry.nickname : tab === "transactions" ? sources[entry.source] || entry.source : (incoming ? "Received from " : "Sent to ") + entry.counterparty;
          const ref = entry.reference || entry.id;
          return <li key={ref}><span className={`ff-gql-symbol ${contact ? "neutral" : incoming ? "credit" : "debit"}`}>{contact ? <Users size={20}/> : incoming ? <ArrowDownLeft size={20}/> : <ArrowUpRight size={20}/>}</span>
            <div className="ff-gql-item"><strong>{name}</strong><span>{contact ? entry.email : formatDate(entry.createdAt) + " IST"}</span><small title={ref}>{ref.slice(0, 12)}…</small></div>
            {!contact && <div className="ff-gql-value"><strong className={incoming ? "ff-gql-positive" : ""}>{incoming ? "+" : "−"}{formatMoney(entry.amountPaise)}</strong><span>Successful</span></div>}
            <button className="ff-gql-btn small" onClick={() => setDetail({ tab, id: ref })} aria-label={`View details ${ref}`}>Details</button>
          </li>;
        })}</ul>}
      <footer className="ff-gql-footer"><span>Page {page} · {result?.items.length || 0} displayed</span><div className="ff-gql-actions">
        <button className="ff-gql-btn small" disabled={listQuery.loading || page <= 1} onClick={() => setPage(v => v - 1)}><ChevronLeft size={16}/> Previous</button>
        <button className="ff-gql-btn small" disabled={listQuery.loading || !result?.pagination.hasNextPage || page >= 10000} onClick={() => setPage(v => v + 1)}>Next <ChevronRight size={16}/></button>
      </div></footer>
    </section>
    {detail && <DetailsDialog key={detail.tab + detail.id} tab={detail.tab} id={detail.id} client={client} close={() => setDetail(null)}/>}
  </section>;
}

export default function FinancialGraphQLPage() {
  const userId = useSelector(state => state.auth.user?.id);
  return userId ? <FinancialScreen key={userId} userId={userId}/> : null;
}

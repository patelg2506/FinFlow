import MfaTransactionField from "../mfa/MfaTransactionField";
import { validTotp } from "../mfa/mfaUiCore";
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Receipt,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { getWallet, getWalletTransactions, addMoney } from "./walletService";
import "./wallet.css";

const moneyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const formatMoney = (paise) => moneyFormatter.format(paise / 100);
const formatDate = (value) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const getError = (error) =>
  error.response?.data?.errors?.[0]?.message ||
  error.response?.data?.message ||
  error.message ||
  "Unable to complete the request.";

function readPending(storageKey) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    return typeof saved?.amount === "string" && typeof saved?.key === "string"
      ? saved
      : null;
  } catch {
    return null;
  }
}

function persistPending(storageKey, pending, previousKey) {
  try {
    if (pending) sessionStorage.setItem(storageKey, JSON.stringify(pending));
    else if (readPending(storageKey)?.key === previousKey) {
      sessionStorage.removeItem(storageKey);
    }
  } catch {
    // Private browsing or storage restrictions: in-memory state still works.
  }
}

function WalletScreen({ overview, userId }) {
  const storageKey = `finflow:demo-credit:${userId}`;
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [mfaCode,setMfaCode]=useState("");
  const mfaEnabled=useSelector(state=>Boolean(state.auth.user?.mfaEnabled));
  const [error, setError] = useState("");
  const [creditError, setCreditError] = useState("");
  const [pending, setPending] = useState(() => readPending(storageKey));
  const [amount, setAmount] = useState(() => readPending(storageKey)?.amount ?? "");
  const submissionLock = useRef(false);
  const mounted = useRef(false);
  const pendingRef = useRef(pending);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    Promise.all([
      getWallet(controller.signal),
      getWalletTransactions(page, controller.signal),
    ]).then(([walletData, history]) => {
      if (controller.signal.aborted) return;
      setWallet(walletData);
      setTransactions(history.data);
      setPagination(history.pagination);
    }).catch((err) => {
      if (!controller.signal.aborted) setError(getError(err));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [page, reload]);

  function refresh() {
    setReload((value) => value + 1);
  }

  function setPendingRequest(value) {
    const previousKey = pendingRef.current?.key;
    pendingRef.current = value;
    // Do not remove a newer operation saved by another mounted screen.
    persistPending(storageKey, value, previousKey);
    if (mounted.current) setPending(value);
  }

  async function handleAddMoney(event) {
    event.preventDefault();
    if (submissionLock.current || !wallet?.simulationEnabled) return;
    const value = amount.trim();
    const valid = /^(0|[1-9]\d{0,6})(\.\d{1,2})?$/.test(value) &&
      Number(value) >= 1 && Number(value) <= 50000;

    if (!pendingRef.current && !valid) {
      setCreditError("Enter ₹1 to ₹50,000 with up to two decimal places.");
      return;
    }

    if (!mfaEnabled || !validTotp(mfaCode)) { setCreditError("Enable 2FA and enter a fresh six-digit code."); return; }
    const verification=mfaCode;setMfaCode("");
    submissionLock.current = true;
    setSubmitting(true);
    setCreditError("");

    try {
      // Reuse the same key after uncertain responses, including page reloads.
      const request = pendingRef.current ?? {
        key: crypto.randomUUID(),
        amount: value,
      };

      setPendingRequest(request);
      const result = await addMoney(request.amount, request.key, verification);
      setPendingRequest(null);

      if (mounted.current) {
        setAmount("");
        setPage(1);
        refresh();
        toast.success(result.message);
      }
    } catch (err) {
      // These are explicit validation/conflict responses from this API.
      // Network errors and server failures may have occurred after a commit;
      // keep the idempotency key for retry rather than creating another credit.
      if (!err.authorizationPhase && [400, 409].includes(err.response?.status)) {
        setPendingRequest(null);
      }

      if (mounted.current) {
        setCreditError(getError(err));
        refresh();
      }
    } finally {
      submissionLock.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }

  return (
    <section className="ff-wallet-page">
      <header className="ff-wallet-heading">
        <div>
          <h1>{overview ? "Financial overview" : "My wallet"}</h1>
          <p>
            {overview
              ? "Your current wallet balance and recorded activity."
              : "Manage your simulated INR wallet and review transactions."}
          </p>
        </div>
        <button
          type="button"
          className="ff-wallet-button ff-wallet-secondary"
          onClick={refresh}
          disabled={loading || submitting}
        >
          <RefreshCw size={17} className={loading ? "ff-wallet-spin" : ""} />
          Refresh
        </button>
      </header>

      {error && (
        <div className="ff-wallet-alert" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" onClick={refresh}>Retry</button>
        </div>
      )}

      {!wallet && loading ? (
        <div className="ff-wallet-loading" role="status">
          <LoaderCircle size={30} className="ff-wallet-spin" />
          Loading wallet...
        </div>
      ) : wallet && (
        <>
          <div className="ff-wallet-summary" aria-busy={loading}>
            <article className="ff-wallet-balance">
              <div className="ff-wallet-balance-top">
                <span>Available balance</span>
                <Wallet size={25} />
              </div>
              <h2>{formatMoney(wallet.balancePaise)}</h2>
              <div className="ff-wallet-balance-bottom">
                <span>INR · Wallet ending {wallet.id.slice(-8).toUpperCase()}</span>
                <span className="ff-wallet-demo">DEMO</span>
              </div>
            </article>

            <div className="ff-wallet-metrics">
              <article className="ff-wallet-metric">
                <div className="ff-wallet-metric-label">
                  <span className="ff-wallet-metric-icon credit"><ArrowDownLeft size={19} /></span>
                  Total credited
                </div>
                <strong>{formatMoney(wallet.totalCreditedPaise)}</strong>
              </article>
              <article className="ff-wallet-metric">
                <div className="ff-wallet-metric-label">
                  <span className="ff-wallet-metric-icon debit"><ArrowUpRight size={19} /></span>
                  Total debited
                </div>
                <strong>{formatMoney(wallet.totalDebitedPaise)}</strong>
              </article>
              <article className="ff-wallet-metric">
                <div className="ff-wallet-metric-label">
                  <span className="ff-wallet-metric-icon neutral"><Receipt size={19} /></span>
                  Transactions
                </div>
                <strong>{wallet.transactionCount.toLocaleString("en-IN")}</strong>
              </article>
            </div>
          </div>

          {overview ? (
            <Link to="/wallet" className="ff-wallet-button ff-wallet-primary ff-wallet-manage">
              <Wallet size={18} /> Manage wallet
            </Link>
          ) : (
            <section className="ff-wallet-card ff-wallet-topup">
              <div>
                <h2>Add money</h2>
                <p>
                  Simulated funds only. No real payment will be processed.
                </p>
              </div>
              {!wallet.simulationEnabled ? (
                <p className="ff-wallet-notice">Demo credits are disabled in this environment.</p>
              ) : (
                <form onSubmit={handleAddMoney} className="ff-wallet-form">
                  {pending && (
                    <div className="ff-wallet-notice" role="status">
                      A previous credit of ₹{pending.amount} is awaiting confirmation.
                      Retry to check or complete the same request without crediting it twice.
                    </div>
                  )}
                  {creditError && <div role="alert" className="ff-wallet-alert">{creditError}</div>}
                  <label htmlFor="ff-wallet-amount">Amount (INR)</label>
                  <div className="ff-wallet-amount-field">
                    <span aria-hidden="true">₹</span>
                    <input
                      id="ff-wallet-amount"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0.00"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      maxLength={10}
                      disabled={submitting || Boolean(pending)}
                      required
                    />
                  </div>
                  <div className="ff-wallet-presets">
                    {[500, 1000, 2000, 5000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={submitting || Boolean(pending)}
                        onClick={() => setAmount(String(preset))}
                        aria-pressed={amount === String(preset)}
                      >₹{preset.toLocaleString("en-IN")}</button>
                    ))}
                  </div>
                  <small>₹1–₹50,000 per simulated credit.</small>
                  <MfaTransactionField code={mfaCode} onChange={setMfaCode} disabled={submitting}/>
                  <button
                    type="submit"
                    className="ff-wallet-button ff-wallet-primary"
                    disabled={loading || submitting || !amount.trim() || !mfaEnabled || !validTotp(mfaCode)}
                  >
                    {submitting
                      ? <LoaderCircle size={18} className="ff-wallet-spin" />
                      : <Plus size={18} />}
                    {submitting ? "Processing..." : pending ? "Retry same credit" : "Add simulated funds"}
                  </button>
                </form>
              )}
            </section>
          )}

          <section className="ff-wallet-card ff-wallet-history" aria-busy={loading}>
            <div className="ff-wallet-history-heading">
              <div>
                <h2>{overview ? "Recent transactions" : "Transaction history"}</h2>
                <p>Successful wallet entries, newest first.</p>
              </div>
              <span className="ff-wallet-count">{wallet.transactionCount} total</span>
            </div>

            {loading && <p className="ff-wallet-history-loading" role="status">Updating transactions…</p>}

            {!transactions.length ? (
              <div className="ff-wallet-empty">
                <Receipt size={32} />
                <h3>No transactions yet</h3>
                <p>Wallet credits will appear here after they are processed.</p>
              </div>
            ) : (
              <ul className="ff-wallet-list">
                {transactions.map((entry) => {
                  const credit = entry.direction === "CREDIT";
                  return (
                    <li key={entry.reference} className="ff-wallet-entry">
                      <span className={`ff-wallet-entry-icon ${credit ? "credit" : "debit"}`}>
                        {credit ? <ArrowDownLeft size={21} /> : <ArrowUpRight size={21} />}
                      </span>
                      <div className="ff-wallet-entry-main">
                        <strong>
                          {entry.source === "DEMO_TOPUP" ? "Simulated wallet credit" : entry.direction}
                        </strong>
                        <span>{formatDate(entry.createdAt)}</span>
                        <span className="ff-wallet-reference" title={entry.reference}>
                          Ref: {entry.reference.slice(0, 12)}
                        </span>
                      </div>
                      <div className="ff-wallet-entry-value">
                        <strong className={credit ? "ff-wallet-credit-text" : "ff-wallet-debit-text"}>
                          {credit ? "+" : "−"}{formatMoney(entry.amountPaise)}
                        </strong>
                        <span>Balance: {formatMoney(entry.balanceAfterPaise)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {!overview && pagination && (
              <footer className="ff-wallet-pagination">
                <span>Page {pagination.page}</span>
                <button
                  type="button"
                  className="ff-wallet-button ff-wallet-secondary"
                  disabled={loading || submitting || !pagination.hasPreviousPage}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                ><ChevronLeft size={17} /> Previous</button>
                <button
                  type="button"
                  className="ff-wallet-button ff-wallet-secondary"
                  disabled={loading || submitting || !pagination.hasNextPage}
                  onClick={() => setPage((value) => value + 1)}
                >Next <ChevronRight size={17} /></button>
              </footer>
            )}
          </section>
        </>
      )}
    </section>
  );
}

export default function WalletPage({ overview = false }) {
  const userId = useSelector((state) => state.auth.user?.id);
  if (!userId) return null;
  return <WalletScreen key={userId} userId={userId} overview={overview} />;
}

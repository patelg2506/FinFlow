import { useEffect, useId, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Bell, Check, CheckCheck, ArrowDownLeft, ArrowUpRight, RefreshCw, X } from "lucide-react";
import { useNotifications } from "./useNotifications";
import { notificationTitle, notificationMoney, badgeLabel } from "./notificationCore";
import "./notifications.css";

const date = value => new Date(value).toLocaleString("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
}) + " IST";

function NotificationItem({ item, busy, onRead }) {
  const received = item.type === "TRANSFER_RECEIVED";
  return <li className={`ff-notice-item ${item.readAt ? "" : "unread"}`}>
    <div className={`ff-notice-icon ${received ? "received" : "sent"}`}>
      {received ? <ArrowDownLeft size={19}/> : <ArrowUpRight size={19}/>}
    </div>
    <div className="ff-notice-info">
      <div className="ff-notice-item-title"><strong>{notificationTitle(item.type)}</strong>
        {!item.readAt && <span className="ff-notice-dot" aria-label="Unread"/>}
      </div>
      <div className="ff-notice-amount">{received ? "+" : "−"} {notificationMoney(item.amountPaise)}</div>
      <time dateTime={item.createdAt}>{date(item.createdAt)}</time>
    </div>
    {!item.readAt && <button type="button" className="ff-notice-icon-btn read"
      title="Mark as read" aria-label={`Mark ${notificationTitle(item.type)} notification as read`}
      onClick={() => onRead(item.id)} disabled={busy}><Check size={17}/></button>}
  </li>;
}

function AccountNotifications({ token }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const close = useRef(null);
  const n = useNotifications(token);
  const count = n.data?.unreadCount;
  const pagination = n.data?.pagination;
  const currentItems = pagination?.page === n.page && n.data?.unreadFilter === n.unread ? n.data?.items : [];
  const closePanel = () => { setOpen(false); trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onOutside = e => { if (root.current && !root.current.contains(e.target)) setOpen(false); };
    const onKey = e => {
      if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return <div className="ff-notice-root" ref={root}>
    <button type="button" ref={trigger} className="ff-notice-bell"
      aria-label={`Notifications${count === undefined ? "" : `, ${count} unread`}`}
      aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => { if (open) setOpen(false); else { n.setPage(1); n.reload(); setOpen(true); } }}>
      <Bell size={21}/>{count > 0 && <span className="ff-notice-count">{badgeLabel(count)}</span>}
    </button>
    {open && <section id={id} className="ff-notice-panel" aria-label="Notifications">
      <div className="ff-notice-head">
        <div><h2>Notifications</h2>
          <div className="ff-notice-status"><span className={n.connected ? "live" : ""}/>
            {n.connected ? "Live updates" : "Syncing with server"}</div>
        </div>
        <button type="button" className="ff-notice-icon-btn" aria-label="Refresh notifications" disabled={n.loading} onClick={n.reload}><RefreshCw size={17}/></button>
        <button type="button" ref={close} className="ff-notice-icon-btn" aria-label="Close notifications" onClick={closePanel}><X size={20}/></button>
      </div>
      <div className="ff-notice-tools">
        <div className="ff-notice-filters" aria-label="Notification filters">
          <button type="button" aria-pressed={!n.unread} onClick={() => n.chooseUnread(false)}>All</button>
          <button type="button" aria-pressed={n.unread} onClick={() => n.chooseUnread(true)}>Unread{count > 0 ? ` (${badgeLabel(count)})` : ""}</button>
        </div>
        <button type="button" className="ff-notice-markall" disabled={!count || n.busy} onClick={() => n.mark()}>
          <CheckCheck size={17}/> Mark all read
        </button>
      </div>
      <div aria-live="polite" className="ff-notice-message">
        {n.error && <p role="alert">{n.error} <button type="button" onClick={n.reload}>Retry</button></p>}
        {n.mutationError && <p role="alert">{n.mutationError}</p>}
      </div>
      <div className="ff-notice-body" aria-busy={n.loading}>
        {n.loading && (!currentItems?.length) ? <div className="ff-notice-empty">Loading notifications…</div>
          : currentItems?.length ? <ul className="ff-notice-list">{currentItems.map(item =>
            <NotificationItem key={item.id} item={item} busy={n.busy} onRead={n.mark}/>)}</ul>
            : !n.error && <div className="ff-notice-empty"><Bell size={28}/><strong>{n.unread ? "You're all caught up" : "No notifications yet"}</strong><span>{n.unread ? "No unread notifications." : "Money sent and received alerts will appear here."}</span></div>}
      </div>
      {pagination && (pagination.hasPreviousPage || pagination.hasNextPage) &&
        <footer className="ff-notice-pages">
          <button type="button" disabled={n.loading || !pagination.hasPreviousPage} onClick={() => n.setPage(p => p - 1)}>Previous</button>
          <span>Page {n.page}</span>
          <button type="button" disabled={n.loading || !pagination.hasNextPage || n.page >= 10000} onClick={() => n.setPage(p => p + 1)}>Next</button>
        </footer>}
    </section>}
  </div>;
}

export default function NotificationBell() {
  const { user, accessToken, isAuthenticated } = useSelector(state => state.auth);
  if (!isAuthenticated || !user?.id || !accessToken) return null;
  return <AccountNotifications key={user.id} token={accessToken}/>;
}

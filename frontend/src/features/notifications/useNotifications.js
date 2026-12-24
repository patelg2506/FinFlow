import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { fetchNotifications, markNotificationRead, markAllNotificationsRead } from "./notificationService";
import { resolveSocketOrigin } from "./notificationCore";

const CHANGE_EVENT = "notifications:changed";
const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";

// Mounted only under a user-keyed component. A new account cannot see old state.
export function useNotifications(token) {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [unread, setUnread] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mutationError, setMutationError] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const mutation = useRef(null);
  const alive = useRef(false);
  const reload = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; mutation.current?.abort(); };
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setConnected(false);
    const origin = import.meta.env.VITE_SOCKET_URL ||
      resolveSocketOrigin(apiBase, window.location.origin);
    const socket = io(origin, { auth: { token }, autoConnect: false,
      reconnection: true, reconnectionDelay: 1000, reconnectionDelayMax: 10000, timeout: 10000 });
    const refresh = () => { if (active) reload(); };
    const onConnect = () => { if (active) { setConnected(true); refresh(); } };
    const onDisconnect = () => { if (active) { setConnected(false); refresh(); } };
    const onError = err => {
      if (!active) return;
      setConnected(false);
      // A REST request uses FinFlow's existing shared Axios refresh lock.
      // On token rotation, this effect reconnects with the replacement token.
      if (err?.data?.code === "AUTH_REQUIRED") refresh();
    };
    const onChange = event => {
      if (!active) return;
      refresh();
      if (event?.reason === "transfer_received") toast.success("Money received. Check your notifications.");
      if (event?.reason === "transfer_sent") toast.success("Money sent. Check your notifications.");
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onError);
    socket.on(CHANGE_EVENT, onChange);
    socket.connect();

    // Recover events missed during reconnect, server restart, or an ambiguous commit.
    // Do not keep polling from hidden tabs; refresh when visible again.
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh();
        // Auth middleware rejection and server disconnect need explicit reconnect.
        if (!socket.active && !socket.connected) socket.connect();
      }
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refresh();
        if (!socket.active && !socket.connected) socket.connect();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      active = false;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onError);
      socket.off(CHANGE_EVENT, onChange);
      socket.disconnect();
    };
  }, [token, reload]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true); setError("");
    fetchNotifications({ page, unread, signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (page > 1 && !result.items.length) { setPage(1); return; }
      setData({ ...result, unreadFilter: unread });
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.response?.data?.message || "Unable to load notifications.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [page, unread, revision, token]);

  async function mark(id) {
    if (mutation.current) return;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true); setMutationError("");
    try {
      if (id) await markNotificationRead(id, controller.signal);
      else await markAllNotificationsRead(controller.signal);
      if (!controller.signal.aborted && alive.current) reload();
    } catch (err) {
      if (!controller.signal.aborted && alive.current) {
        setMutationError(err.response?.data?.message || "Unable to update notifications.");
      }
    } finally {
      if (mutation.current === controller) mutation.current = null;
      if (!controller.signal.aborted && alive.current) setBusy(false);
    }
  }

  const chooseUnread = value => { setUnread(value); setPage(1); };
  return { data, page, setPage, unread, chooseUnread, loading, error, mutationError, connected, busy, mark, reload };
}

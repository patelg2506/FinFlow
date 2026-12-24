// Pure core: inject JWT verifier, account lookup and clock for unit tests.
export const notificationRoom = userId => "finflow:user:" + userId;
export const CHANGE_EVENT = "notifications:changed";

export async function authenticateSocket(token, { verify, findAccount, now = Date.now }) {
  if (typeof token !== "string" || !token || token.length > 4096) throw new Error("Invalid access token");
  const decoded = verify(token);
  if (decoded?.type !== "access" || !/^[0-9a-f]{24}$/i.test(decoded.sub ?? "") ||
      typeof decoded.sub !== "string" || !Number.isSafeInteger(decoded.exp) || decoded.exp * 1000 <= now()) {
    throw new Error("Invalid or expired access token");
  }
  const user = await findAccount(decoded.sub);
  if (!user || user.status !== "ACTIVE" || !["USER", "ADMIN"].includes(user.role) || decoded.exp * 1000 <= now()) {
    throw new Error("Account unavailable or token expired");
  }
  return { userId: decoded.sub.toLowerCase(), expiresAt: decoded.exp * 1000 };
}

export function sendChange(io, userId, reason) {
  // No financial data or tokens on the socket. REST authorization controls details.
  if (!io) return;
  io.to(notificationRoom(userId)).emit(CHANGE_EVENT, { reason });
}

export function bindNotificationSockets(io, dependencies) {
  io.use(async (socket, next) => {
    try {
      socket.data.identity = await authenticateSocket(socket.handshake.auth?.token, dependencies);
      next();
    } catch {
      const error = new Error("Authentication required");
      error.data = { code: "AUTH_REQUIRED" };
      next(error);
    }
  });
  io.on("connection", async socket => {
    const { userId, expiresAt } = socket.data.identity;
    delete socket.handshake.auth.token;
    const remaining = expiresAt - (dependencies.now ?? Date.now)();
    if (remaining <= 0) { socket.disconnect(true); return; }
    let checking = false;
    const expire = setTimeout(() => socket.disconnect(true), Math.min(remaining, 2147483647));
    const revalidate = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const user = await dependencies.findAccount(userId);
        if (!user || user.status !== "ACTIVE" || !["USER", "ADMIN"].includes(user.role)) socket.disconnect(true);
      } catch { socket.disconnect(true); }
      finally { checking = false; }
    }, 60000);
    expire.unref?.();
    revalidate.unref?.();
    socket.once("disconnect", () => { clearTimeout(expire); clearInterval(revalidate); });
    try {
      // Room is derived solely from verified identity. No join-room client event.
      await socket.join(notificationRoom(userId));
    } catch { socket.disconnect(true); }
  });
}

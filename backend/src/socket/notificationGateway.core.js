// Pure core: inject JWT verifier, account lookup and clock for unit tests.
export const notificationRoom = userId => "finflow:user:" + userId;
export const CHANGE_EVENT = "notifications:changed";
export const SECURITY_ROOM = "finflow:security:admin";
export const SECURITY_CHANGE_EVENT = "security:changed";
export function sendSecurityChange(io) { if (io) io.to(SECURITY_ROOM).emit(SECURITY_CHANGE_EVENT, { changed: true }); }

export async function authenticateSocket(token, { verify, findAccount, lookupSession, now = Date.now }) {
  if (typeof token !== "string" || !token || token.length > 4096) throw new Error("Invalid access token");
  const decoded = verify(token);
  if (decoded?.type !== "access" || !/^[0-9a-f]{24}$/i.test(decoded.sub ?? "") ||
      typeof decoded.sub !== "string" || !Number.isSafeInteger(decoded.exp) || decoded.exp * 1000 <= now()) {
    throw new Error("Invalid or expired access token");
  }
  const user = lookupSession ? await lookupSession(decoded) : await findAccount(decoded.sub);
  if (!user || user.status !== "ACTIVE" || !["USER", "ADMIN"].includes(user.role) || decoded.exp * 1000 <= now()) {
    throw new Error("Account unavailable or token expired");
  }
  return { userId: decoded.sub.toLowerCase(), expiresAt: decoded.exp * 1000,
    ...(user.role === "ADMIN" && (!lookupSession || user.mfaEnabled) ? { isAdmin: true } : {}),
    ...(lookupSession ? { claims: {type:"access",sub:decoded.sub,sid:decoded.sid,mv:decoded.mv,mfa:decoded.mfa} } : {}) };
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
    const { userId, expiresAt, isAdmin, claims } = socket.data.identity;
    delete socket.handshake.auth.token;
    const remaining = expiresAt - (dependencies.now ?? Date.now)();
    if (remaining <= 0) { socket.disconnect(true); return; }
    let checking = false;
    const expire = setTimeout(() => socket.disconnect(true), Math.min(remaining, 2147483647));
    const revalidate = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const user = claims ? await dependencies.lookupSession(claims) : await dependencies.findAccount(userId);
        if (!user || user.status !== "ACTIVE" || !["USER", "ADMIN"].includes(user.role) || (isAdmin && (user.role !== "ADMIN" || (claims && !user.mfaEnabled)))) socket.disconnect(true);
      } catch { socket.disconnect(true); }
      finally { checking = false; }
    }, 60000);
    expire.unref?.();
    revalidate.unref?.();
    socket.once("disconnect", () => { clearTimeout(expire); clearInterval(revalidate); });
    try {
      // Room is derived solely from verified identity. No join-room client event.
      await socket.join(notificationRoom(userId));
      if (isAdmin) await socket.join(SECURITY_ROOM);
    } catch { socket.disconnect(true); }
  });
}

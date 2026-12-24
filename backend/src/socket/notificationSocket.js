import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import User from "../models/User.js";
import { bindNotificationSockets, sendChange } from "./notificationGateway.core.js";

let io;
const allowedOrigin = new URL(env.FRONTEND_URL).origin;
export function initializeNotificationSocket(httpServer) {
  if (io) throw new Error("Socket.IO already initialized");
  io = new Server(httpServer, {
    cors: { origin: allowedOrigin, methods: ["GET", "POST"] },
    // Browsers send Origin for WebSockets. Keep authenticated non-browser clients usable.
    allowRequest: (req, callback) => callback(null, !req.headers.origin || req.headers.origin === allowedOrigin),
    maxHttpBufferSize: 8192,
  });
  bindNotificationSockets(io, {
    verify: token => jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: "finflow-api", audience: "finflow-client", algorithms: ["HS256"],
    }),
    findAccount: id => User.findById(id).select("role status").lean().maxTimeMS(3000),
  });
  return io;
}

// Live delivery is best-effort; stored notifications remain available via REST.
export function publishNotificationChange(userId, reason) {
  try { sendChange(io, userId, reason); }
  catch { console.error("Notification signal failed; REST history remains available"); }
}

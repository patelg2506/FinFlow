
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { env } from "../config/env.js";


export const generateAccessToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      type: "access",
      ver: user.authVersion ?? 0,
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      issuer: "finflow-api",
      audience: "finflow-client",
    }
  );
};

export const generateRefreshToken = (user, sessionId) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      sid: sessionId,
      type: "refresh",
      ver: user.authVersion ?? 0,
      jti: crypto.randomUUID(),
    },
    env.JWT_REFRESH_SECRET,
    {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN,
      issuer: "finflow-api",
      audience: "finflow-client",
    }
  );
};


export const hashToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

export const generateSessionId = () => {
  return crypto.randomUUID();
};

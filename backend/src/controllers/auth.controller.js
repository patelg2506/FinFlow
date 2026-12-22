import jwt from "jsonwebtoken";
import {
  generateAccessToken,
  generateRefreshToken,
  generateSessionId,
  hashToken,
} from "../utils/token.util.js";

import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { registerSchema, loginSchema } from "../validations/auth.validation.js";
import { env } from "../config/env.js";

export const registerUser = async (req, res, next) => {
  try {
    // 1. Validate request body
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, email, password } = validation.data;

    // 2. Check whether user already exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    // 3. Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 4. Create user
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: "USER",
    });

    // 5. Return safe response
    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
        },
      },
    });
  } catch (error) {
    // Handle duplicate email race condition
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    next(error);
  }
};



export const loginUser = async (req, res, next) => {
  try {
    // 1. Validate request
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { email, password } = validation.data;

    // 2. Find user and explicitly select hidden fields
    const user = await User.findOne({ email }).select(
      "+passwordHash +refreshSessions"
    );

    // Use the same response for an unknown email or wrong password
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // 3. Verify password
    const isPasswordValid = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // 4. Check account status
    if (user.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "Your account is unavailable",
      });
    }

    // 5. Generate tokens
    const sessionId = generateSessionId();

    const accessToken = generateAccessToken(user);

    const refreshToken = generateRefreshToken(user, sessionId);

    const sessionResult = await User.updateOne(
      {
        _id: user._id,
        passwordHash: user.passwordHash,
        authVersion: user.authVersion,
        status: "ACTIVE",
        role: user.role,
      },
      {
        $push: {
          refreshSessions: {
            sessionId,
            tokenHash: hashToken(refreshToken),
            expiresAt: new Date(
              Date.now() + 7 * 24 * 60 * 60 * 1000
            ),
          },
        },
      }
    );

    if (sessionResult.modifiedCount !== 1) {
      return res.status(401).json({
        success: false,
        message: "Account changed. Please sign in again.",
      });
    }

    // 7. Set refresh token in HttpOnly cookie
    res.cookie("finflow_refresh", refreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAME_SITE,
      path: "/api/v1/auth",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // 8. Return access token and safe user details
    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        accessToken,
        tokenType: "Bearer",
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};


export const refreshAccessToken = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.finflow_refresh;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: "Refresh token is missing. Please login again.",
      });
    }

    // 1. Verify JWT signature, issuer and audience
    let decoded;

    try {
      decoded = jwt.verify(
        refreshToken,
        env.JWT_REFRESH_SECRET,
        {
          issuer: "finflow-api",
          audience: "finflow-client",
        }
      );
    } catch {
      res.clearCookie("finflow_refresh", {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAME_SITE,
        path: "/api/v1/auth",
      });

      return res.status(401).json({
        success: false,
        message: "Invalid or expired refresh token. Please login again.",
      });
    }

    // 2. Validate token type and required claims
    if (
      decoded.type !== "refresh" ||
      typeof decoded.sub !== "string" ||
      typeof decoded.sid !== "string"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid refresh token.",
      });
    }

    // 3. Find user and hidden refresh sessions
    const user = await User.findById(decoded.sub).select(
      "+refreshSessions"
    );

    if (!user || user.status !== "ACTIVE") {
      return res.status(401).json({
        success: false,
        message: "Account unavailable. Please login again.",
      });
    }

    if (decoded.ver !== user.authVersion) {
      res.clearCookie("finflow_refresh", {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAME_SITE,
        path: "/api/v1/auth",
      });

      return res.status(401).json({
        success: false,
        message: "Session expired. Please sign in again.",
      });
    }

    // 4. Find matching session
    const session = user.refreshSessions.find(
      (item) => item.sessionId === decoded.sid
    );

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Session not found. Please login again.",
      });
    }

    const incomingTokenHash = hashToken(refreshToken);

    // 5. Detect refresh token reuse
    if (session.tokenHash !== incomingTokenHash) {
      // Revoke this session because an old token was reused.
      await User.updateOne(
        { _id: user._id },
        {
          $pull: {
            refreshSessions: { sessionId: decoded.sid },
          },
        }
      );

      res.clearCookie("finflow_refresh", {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAME_SITE,
        path: "/api/v1/auth",
      });

      return res.status(401).json({
        success: false,
        message: "Refresh token reuse detected. Please login again.",
      });
    }

    // 6. Check session expiration
    if (session.expiresAt <= new Date()) {
      await User.updateOne(
        { _id: user._id },
        {
          $pull: {
            refreshSessions: { sessionId: decoded.sid },
          },
        }
      );

      return res.status(401).json({
        success: false,
        message: "Session expired. Please login again.",
      });
    }

    // 7. Generate replacement tokens
    const newAccessToken = generateAccessToken(user);

    const newRefreshToken = generateRefreshToken(
      user,
      decoded.sid
    );

    const newRefreshTokenHash = hashToken(newRefreshToken);

    const newExpiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    );

    // 8. Atomically replace the old refresh token hash.
    // Only one request using the old token can succeed.
    const rotationResult = await User.updateOne(
      {
        _id: user._id,
        refreshSessions: {
          $elemMatch: {
            sessionId: decoded.sid,
            tokenHash: incomingTokenHash,
            expiresAt: { $gt: new Date() },
          },
        },
        status: "ACTIVE",
        authVersion: user.authVersion,
      },
      {
        $set: {
          "refreshSessions.$.tokenHash": newRefreshTokenHash,
          "refreshSessions.$.expiresAt": newExpiresAt,
        },
      }
    );

    if (rotationResult.modifiedCount !== 1) {
      return res.status(401).json({
        success: false,
        message: "Refresh token is no longer valid. Please login again.",
      });
    }

    // 9. Send new refresh token as HttpOnly cookie
    res.cookie("finflow_refresh", newRefreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAME_SITE,
      path: "/api/v1/auth",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // 10. Return new access token
    return res.status(200).json({
      success: true,
      message: "Access token refreshed successfully",
      data: {
        accessToken: newAccessToken,
        tokenType: "Bearer",
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const logoutUser = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.finflow_refresh;

    let decoded = null;

    if (refreshToken) {
      try {
        decoded = jwt.verify(
          refreshToken,
          env.JWT_REFRESH_SECRET,
          {
            issuer: "finflow-api",
            audience: "finflow-client",
          }
        );
      } catch {
        // The cookie is invalid or expired.
      }
    }

    if (
      decoded?.type === "refresh" &&
      typeof decoded.sub === "string" &&
      typeof decoded.sid === "string"
    ) {
      // Database errors now reach the outer error handler.
      await User.updateOne(
        { _id: decoded.sub },
        {
          $pull: {
            refreshSessions: {
              sessionId: decoded.sid,
              tokenHash: hashToken(refreshToken),
            },
          },
        }
      );
    }

    res.clearCookie("finflow_refresh", {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAME_SITE,
      path: "/api/v1/auth",
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });

  } catch (error) {
    next(error);
  }
};


export const getCurrentUser = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
  });
};
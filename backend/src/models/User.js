
import mongoose from "mongoose";

const refreshSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: ["USER", "ADMIN"],
      default: "USER",
    },

    status: {
      type: String,
      enum: ["ACTIVE", "BLOCKED"],
      default: "ACTIVE",
    },

    // Private MFA records. Legacy users are not enrolled until confirmed.
    mfaEnabled: { type: Boolean, default: false },
    mfaVersion: { type: Number, default: 0, min: 0, select: false },
    mfaSecret: { type: String, select: false },
    mfaLastStep: { type: Number, default: -1, select: false },
    mfaRecoveryHashes: { type: [String], default: [], select: false },
    mfaPending: { type: new mongoose.Schema({
      sealed: String, nonce: String, expiresAt: Date, sessionId: String
    }, { _id: false }), select: false },
    mfaLogin: { type: new mongoose.Schema({
      tokenHash: String, expiresAt: Date, attempts: Number
    }, { _id: false }), select: false },
    mfaTransaction: { type: new mongoose.Schema({
      tokenHash: String, binding: String, sessionId: String, expiresAt: Date
    }, { _id: false }), select: false },
    mfaAttemptBucket: { type: Number, select: false },
    mfaAttemptCount: { type: Number, select: false },

    refreshSessions: {
      type: [refreshSessionSchema],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ "mfaLogin.tokenHash": 1 }, { sparse: true });

const User = mongoose.model("User", userSchema);

export default User;

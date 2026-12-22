import bcrypt from "bcryptjs";
import { env } from "../config/env.js";

import {
  updateProfileSchema,
  changePasswordSchema,
} from "../validations/user.validation.js";

import User from "../models/User.js";

export const getMyProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select(
      "name email role status createdAt"
    );

    if (!user || user.status !== "ACTIVE") {
      return res.status(401).json({
        success: false,
        message: "User account is unavailable.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile fetched successfully.",
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};


export const updateMyProfile = async (req, res, next) => {
  try {
    const result = updateProfileSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: result.error.issues,
      });
    }

    const user = await User.findOneAndUpdate(
      {
        _id: req.user.id,
        status: "ACTIVE",
        authVersion: req.user.authVersion,
      },
      {
        $set: {
          name: result.data.name,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("name email role status createdAt");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Account or session is unavailable",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
      },
    });

  } catch (error) {
    next(error);
  }
};


export const changeMyPassword = async (req, res, next) => {
  try {
    const result =
      changePasswordSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: result.error.issues,
      });
    }

    const { currentPassword, newPassword } = result.data;

    const user = await User.findOne({
      _id: req.user.id,
      status: "ACTIVE",
      authVersion: req.user.authVersion,
    }).select("+passwordHash");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Account or session is unavailable",
      });
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.passwordHash
    );

    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    const isSamePassword = await bcrypt.compare(
      newPassword,
      user.passwordHash
    );

    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different",
      });
    }

    const passwordHash = await bcrypt.hash(
      newPassword,
      12
    );

    const updateResult = await User.updateOne(
      {
        _id: user._id,
        status: "ACTIVE",
        authVersion: user.authVersion,
        passwordHash: user.passwordHash,
      },
      {
        $set: {
          passwordHash,
          refreshSessions: [],
        },
        $inc: {
          authVersion: 1,
        },
      }
    );

    if (updateResult.modifiedCount !== 1) {
      return res.status(409).json({
        success: false,
        message: "Account changed. Please try again.",
      });
    }

    res.clearCookie("finflow_refresh", {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAME_SITE,
      path: "/api/v1/auth",
    });

    return res.status(200).json({
      success: true,
      message: "Password changed successfully. Please sign in again.",
    });

  } catch (error) {
    next(error);
  }
};

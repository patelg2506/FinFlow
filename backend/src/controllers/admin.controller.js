import { setAuditEffect } from "../audit/auditCore.js";
import User from "../models/User.js";

import {
  getUsersSchema,
  userIdSchema,
  updateUserStatusSchema,
  updateUserRoleSchema,
} from "../validations/admin.validation.js";

const USER_FIELDS =
  "_id name email role status createdAt updatedAt";

const validationError = (res, error) => {
  return res.status(400).json({
    success: false,
    message: "Validation failed",
    errors: error.issues,
  });
};

const escapeRegex = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};


export const getAllUsers = async (req, res, next) => {
  try {
    const result = getUsersSchema.safeParse(req.query);

    if (!result.success) {
      return validationError(res, result.error);
    }

    const {
      page,
      limit,
      search,
      role,
      status,
      sortBy,
      sortOrder,
    } = result.data;

    const filter = {};

    // Search by name or email
    if (search) {
      const safeSearch = escapeRegex(search);

      filter.$or = [
        {
          name: {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          email: {
            $regex: safeSearch,
            $options: "i",
          },
        },
      ];
    }

    // Filter by role
    if (role) {
      filter.role = role;
    }

    // Filter by account status
    if (status) {
      filter.status = status;
    }

    // Pagination
    const skip = (page - 1) * limit;

    // Sorting
    const direction = sortOrder === "asc" ? 1 : -1;

    const sort = {
      [sortBy]: direction,
      _id: direction,
    };

    // Execute independent queries in parallel
    const [users, totalUsers] = await Promise.all([
      User.find(filter)
        .select(USER_FIELDS)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(totalUsers / limit);

    return res.status(200).json({
      success: true,
      message: "Users fetched successfully",

      data: users,

      pagination: {
        currentPage: page,
        limit,
        totalUsers,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};


export const getUserById = async (req, res, next) => {
  try {
    const result = userIdSchema.safeParse(req.params);

    if (!result.success) {
      return validationError(res, result.error);
    }

    const { id } = result.data;

    const user = await User.findById(id)
      .select(USER_FIELDS)
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User fetched successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};


export const updateUserStatus = async (req, res, next) => {
  try {
    const paramsResult = userIdSchema.safeParse(req.params);

    if (!paramsResult.success) {
      return validationError(res, paramsResult.error);
    }

    const bodyResult =
      updateUserStatusSchema.safeParse(req.body);

    if (!bodyResult.success) {
      return validationError(res, bodyResult.error);
    }

    const { id } = paramsResult.data;
    const { status } = bodyResult.data;

    // Prevent administrator from blocking their own account
    if (
      id.toLowerCase() === req.user.id &&
      status === "BLOCKED"
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot block your own account",
      });
    }

    const updateData = { status };

    // Revoke all sessions and challenges atomically on status changes.
    updateData.refreshSessions = [];

    // Restrict this operation to regular user accounts
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: id,
        role: "USER",
      },
      {
        $set: updateData,
        $inc: { mfaVersion: 1 },
        $unset: { mfaLogin: 1, mfaPending: 1, mfaTransaction: 1 },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select(USER_FIELDS);

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "Manageable user account not found",
      });
    }

    setAuditEffect(req, { effect: "USER_STATUS_CHANGED", targetType: "USER", targetId: updatedUser._id, change: status });

    return res.status(200).json({
      success: true,
      message:
        status === "BLOCKED"
          ? "User blocked successfully"
          : "User activated successfully",
      data: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};



export const updateUserRole = async (req, res, next) => {
  try {
    const paramsResult = userIdSchema.safeParse(req.params);

    if (!paramsResult.success) {
      return validationError(res, paramsResult.error);
    }

    const bodyResult =
      updateUserRoleSchema.safeParse(req.body);

    if (!bodyResult.success) {
      return validationError(res, bodyResult.error);
    }

    const { id } = paramsResult.data;
    const { role } = bodyResult.data;

    // Prevent self-demotion
    if (id.toLowerCase() === req.user.id) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own role",
      });
    }

    // For now, allow only promotion of active regular users
    if (role !== "ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Administrator demotion is not supported",
      });
    }

    const updatedUser = await User.findOneAndUpdate(
      {
        _id: id,
        role: "USER",
        status: "ACTIVE",
      },
      {
        $set: {
          role: "ADMIN",
          refreshSessions: [],
        },
        $inc: { mfaVersion: 1 },
        $unset: { mfaLogin: 1, mfaPending: 1, mfaTransaction: 1 },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select(USER_FIELDS);

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "Eligible user account not found",
      });
    }

    setAuditEffect(req, { effect: "USER_ROLE_CHANGED", targetType: "USER", targetId: updatedUser._id, change: role });

    return res.status(200).json({
      success: true,
      message: "User role updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};


export const getAdminStats = async (req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      blockedUsers,
      totalAdmins,
      regularUsers,
    ] = await Promise.all([
      User.countDocuments(),

      User.countDocuments({
        status: "ACTIVE",
      }),

      User.countDocuments({
        status: "BLOCKED",
      }),

      User.countDocuments({
        role: "ADMIN",
      }),

      User.countDocuments({
        role: "USER",
      }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Admin statistics fetched successfully",
      data: {
        totalUsers,
        activeUsers,
        blockedUsers,
        totalAdmins,
        regularUsers,
      },
    });
  } catch (error) {
    next(error);
  }
};

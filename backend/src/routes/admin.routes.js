
import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";

import { authorize } from "../middleware/authorize.middleware.js";

import {
  getAllUsers,
  getUserById,
  updateUserStatus,
  updateUserRole,
  getAdminStats,
} from "../controllers/admin.controller.js";

const router = Router();

// Apply authentication and authorization to all admin routes
router.use(authenticate);
router.use(authorize("ADMIN"));

// Dashboard statistics
router.get("/stats", getAdminStats);

// User management
router.get("/users", getAllUsers);

router.get("/users/:id", getUserById);

router.patch("/users/:id/status", updateUserStatus);

router.patch("/users/:id/role", updateUserRole);

export default router;

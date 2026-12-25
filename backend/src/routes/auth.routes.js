
import { Router } from "express";

import {
  registerUser,
  loginUser,
  refreshAccessToken,
  logoutUser,
  getCurrentUser
} from "../controllers/auth.controller.js";

import { authenticate, requireAdminMfa } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";

const router = Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/refresh", refreshAccessToken);
router.post("/logout", logoutUser);
router.get("/me", authenticate, getCurrentUser);

// Accessible to USER and ADMIN
router.get(
  "/user-access",
  authenticate,
  authorize("USER", "ADMIN"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "User access granted.",
      role: req.user.role,
    });
  }
);

// Accessible only to ADMIN
router.get(
  "/admin-access",
  authenticate,
  authorize("ADMIN"),
  requireAdminMfa,
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Admin access granted.",
      role: req.user.role,
    });
  }
);


export default router;

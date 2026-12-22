
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { authenticate } from "../middleware/auth.middleware.js";

import {
  getMyProfile,
  updateMyProfile,
  changeMyPassword,
} from "../controllers/user.controller.js";

const router = Router();

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Please try again later.",
  },
});

// All user routes require authentication
router.use(authenticate);

router.get("/me", getMyProfile);

router.patch("/me", updateMyProfile);

router.patch(
  "/me/password",
  passwordLimiter,
  changeMyPassword
);

export default router;

import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import {
  listBeneficiaries, getBeneficiary, addBeneficiary, updateBeneficiary, deleteBeneficiary,
} from "../controllers/beneficiary.controller.js";

const router = Router();
router.use(authenticate, authorize("USER", "ADMIN"));
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

// A lightweight authenticated-account limit using the dependency already in FinFlow.
// The default memory store is intended for this single-process learning application.
const addLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user.id,
  message: { success: false, message: "Too many add attempts. Please try again later." },
});

router.get("/", listBeneficiaries);
router.post("/", addLimiter, addBeneficiary);
router.get("/:id", getBeneficiary);
router.patch("/:id", updateBeneficiary);
router.delete("/:id", deleteBeneficiary);

export default router;

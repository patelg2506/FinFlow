import { Router } from "express";
import { walletMutationLimiter } from "../middleware/securityRateLimit.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import {
  getMyWallet,
  addMoney,
  getMyTransactions,
} from "../controllers/wallet.controller.js";

const router = Router();
router.use(authenticate, authorize("USER", "ADMIN"));
router.get("/me", getMyWallet);
router.post("/add-money", walletMutationLimiter, addMoney);
router.get("/transactions", getMyTransactions);

export default router;

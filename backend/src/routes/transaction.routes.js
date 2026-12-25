import { Router } from "express";
import { walletMutationLimiter } from "../middleware/securityRateLimit.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { listTransactions, transactionDetails, exportTransactions, debitTransaction } from "../controllers/transaction.controller.js";

const router = Router();
router.use(authenticate, authorize("USER", "ADMIN"));
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.get("/", listTransactions);
router.get("/export", exportTransactions); // Put fixed routes above the reference parameter.
router.post("/debit", walletMutationLimiter, debitTransaction);
router.get("/:reference", transactionDetails);

export default router;

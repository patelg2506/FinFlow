import { Router } from "express";
import { walletMutationLimiter } from "../middleware/securityRateLimit.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { createTransfer, listTransfers, transferDetails, transferByKey } from "../controllers/transfer.controller.js";

const router = Router();
router.use(authenticate, authorize("USER", "ADMIN"));
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.post("/", walletMutationLimiter, createTransfer);
router.get("/", listTransfers);
router.get("/by-key/:key", transferByKey);
router.get("/:reference", transferDetails);
export default router;

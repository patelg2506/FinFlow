import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { getStatement, downloadStatementCsv, downloadStatementPdf } from "../controllers/statement.controller.js";

const router = Router();
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.use(authenticate, authorize("USER", "ADMIN"));
// User identity is verified; use per-user limits, not client-provided identifiers.
const previewLimit = rateLimit({ windowMs: 60000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false,
  keyGenerator: req => req.user.id, message: { success: false, message: "Too many statement requests. Try again shortly." } });
const downloadLimit = rateLimit({ windowMs: 60000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false,
  keyGenerator: req => req.user.id, message: { success: false, message: "Too many downloads. Try again shortly." } });
router.get("/", previewLimit, getStatement);
router.get("/pdf", downloadLimit, downloadStatementPdf);
router.get("/csv", downloadLimit, downloadStatementCsv);
export default router;

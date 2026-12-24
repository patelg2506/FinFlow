import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { getAnalyticsOverview } from "../controllers/analytics.controller.js";

const router = Router();
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.use(authenticate, authorize("USER", "ADMIN"));
router.get("/overview", getAnalyticsOverview);
export default router;

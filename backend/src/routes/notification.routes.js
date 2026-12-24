import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { listNotifications, readNotification, readAllNotifications } from "../controllers/notification.controller.js";

const router = Router();
router.use(authenticate, authorize("USER", "ADMIN"));
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.get("/", listNotifications);
router.patch("/read-all", readAllNotifications);
router.patch("/:id/read", readNotification);
export default router;

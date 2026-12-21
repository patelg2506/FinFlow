
import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { getMyProfile } from "../controllers/user.controller.js";

const router = Router();

// All routes below this middleware require authentication.
router.use(authenticate);

router.get("/me", getMyProfile);

export default router;

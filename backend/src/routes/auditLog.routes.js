import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { listAuditLogs } from "../controllers/auditLog.controller.js";
const router=Router();
router.use((_req,res,next)=>{res.set("Cache-Control","no-store");next();});
router.use(authenticate,authorize("ADMIN"));
router.get("/",rateLimit({windowMs:60000,limit:60,standardHeaders:"draft-7",legacyHeaders:false,
  keyGenerator:req=>req.user.id,message:{success:false,message:"Too many audit requests. Try again shortly."}}),listAuditLogs);
export default router;

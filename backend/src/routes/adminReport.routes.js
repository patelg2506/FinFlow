import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/authorize.middleware.js";
import { getAdminOverview,getAdminTransactions,downloadAdminTransactions } from "../controllers/adminReport.controller.js";

const router=Router();
router.use((_req,res,next)=>{ res.set("Cache-Control","no-store"); next(); });
router.use(authenticate,authorize("ADMIN"));
const limit = (count,message) => rateLimit({windowMs:60000,limit:count,standardHeaders:"draft-7",legacyHeaders:false,
  keyGenerator:req=>req.user.id,message:{success:false,message}});
const readLimit=limit(60,"Too many report requests. Try again shortly.");
const exportLimit=limit(10,"Too many report downloads. Try again shortly.");
router.get("/overview",readLimit,getAdminOverview);
router.get("/transactions",readLimit,getAdminTransactions);
router.get("/transactions/csv",exportLimit,downloadAdminTransactions);
export default router;

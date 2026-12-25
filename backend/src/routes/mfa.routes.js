import {Router} from "express";
import {authenticate} from "../middleware/auth.middleware.js";
import {status,start,confirm,verifyLogin,disable,authorizeTransaction} from "../controllers/mfa.controller.js";
const router=Router();
router.use((_req,res,next)=>{res.set("Cache-Control","no-store");next();});
router.post("/login/verify",verifyLogin); // limited challenge, NOT access-token authentication
router.use(authenticate);
router.get("/status",status);
router.post("/setup",start);
router.post("/confirm",confirm);
router.post("/disable",disable);
router.post("/transaction/authorize",authorizeTransaction);
export default router;

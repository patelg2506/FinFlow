import AuditLog from "../models/AuditLog.js";
import { createAuditLogService,SAFE_AUDIT_FIELDS } from "../services/auditLog.service.js";
import { parseAuditFilters } from "../validations/auditLog.validation.js";
const service=createAuditLogService((query,limit)=>AuditLog.find(query).select(SAFE_AUDIT_FIELDS)
  .sort({occurredAt:-1,_id:-1}).limit(limit).lean().maxTimeMS(5000).exec());
export async function listAuditLogs(req,res,next){
  try{res.json({success:true,data:await service.list(parseAuditFilters(req.query))});}
  catch(error){next(error);}
}

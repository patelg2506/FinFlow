import SecurityEvent from "../models/SecurityEvent.js";
import {createSecurityQueryService,parseSecurityFilters,SECURITY_FIELDS} from "../security/securityQuery.js";
const service=createSecurityQueryService((query,limit)=>SecurityEvent.find(query).select(SECURITY_FIELDS)
 .sort({occurredAt:-1,_id:-1}).limit(limit).lean().maxTimeMS(5000).exec());
export async function listSecurityEvents(req,res,next){
 try{res.json({success:true,data:await service.list(parseSecurityFilters(req.query))});}
 catch(error){next(error);}
}

import { parseAnalyticsFilters } from "./analytics.validation.js";
import { AUDIT_ACTIONS,AUDIT_OUTCOMES,uuid,objectId } from "../audit/auditCore.js";
const invalid=message=>{throw Object.assign(new Error(message),{statusCode:400});};

export function encodeAuditCursor(row){
  return Buffer.from(JSON.stringify({at:new Date(row.occurredAt).toISOString(),id:String(row._id)})).toString("base64url");
}
export function decodeAuditCursor(value){
  if(typeof value!=="string"||!value||value.length>220||!/^[A-Za-z0-9_-]+$/.test(value))invalid("Invalid audit cursor");
  try{
    const parsed=JSON.parse(Buffer.from(value,"base64url").toString("utf8"));
    const at=new Date(parsed.at),id=objectId(parsed.id);
    if(Object.keys(parsed).length!==2||!id||typeof parsed.at!=="string"||!Number.isFinite(at.getTime())||at.toISOString()!==parsed.at)throw Error();
    return {at,id};
  }catch{invalid("Invalid audit cursor");}
}
export function parseAuditFilters(query={},now=Date.now()){
  const allowed=["from","to","action","outcome","actorId","requestId","correlationId","cursor","limit"];
  if(!query||typeof query!=="object"||Array.isArray(query)||Object.keys(query).some(k=>!allowed.includes(k)||typeof query[k]!=="string"))invalid("Invalid audit filters");
  const range=parseAnalyticsFilters(Object.fromEntries(["from","to"].filter(k=>query[k]!==undefined).map(k=>[k,query[k]])),now);
  const action=query.action??"",outcome=query.outcome??"";
  if(action&&!AUDIT_ACTIONS.includes(action))invalid("Invalid action");
  if(outcome&&!AUDIT_OUTCOMES.includes(outcome))invalid("Invalid outcome");
  const actorId=query.actorId?objectId(query.actorId):null;
  const requestId=query.requestId?uuid(query.requestId):null;
  const correlationId=query.correlationId?uuid(query.correlationId):null;
  if((query.actorId&&!actorId)||(query.requestId&&!requestId)||(query.correlationId&&!correlationId))invalid("Invalid actor or correlation identifier");
  const limit=query.limit===undefined?25:Number(query.limit);
  if(query.limit!==undefined&&(!/^[1-9]\d*$/.test(query.limit)||!Number.isSafeInteger(limit)||limit>100))invalid("Invalid limit");
  const cursor=query.cursor?decodeAuditCursor(query.cursor):null;
  if(cursor&&(cursor.at.getTime()<range.fromEpoch*1000||cursor.at.getTime()>=range.untilEpoch*1000))invalid("Cursor outside selected date range");
  return {...range,action,outcome,actorId,requestId,correlationId,cursor,limit};
}

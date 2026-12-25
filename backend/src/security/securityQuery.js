import {parseAnalyticsFilters} from "../validations/analytics.validation.js";
import {decodeAuditCursor,encodeAuditCursor} from "../validations/auditLog.validation.js";
import {OPERATIONS,DECISIONS} from "./riskCore.js";
const invalid=message=>{throw Object.assign(new Error(message),{statusCode:400});};
export function parseSecurityFilters(query={},now=Date.now()){
 const keys=["from","to","operation","decision","limit","cursor"];
 if(!query||typeof query!=="object"||Array.isArray(query)||Object.keys(query).some(k=>!keys.includes(k)||typeof query[k]!=="string"))invalid("Invalid security filters");
 const range=parseAnalyticsFilters(Object.fromEntries(["from","to"].filter(k=>query[k]!==undefined).map(k=>[k,query[k]])),now);
 const operation=query.operation||"",decision=query.decision||"";
 if((operation&&!OPERATIONS.includes(operation))||(decision&&!DECISIONS.includes(decision)))invalid("Invalid operation or decision");
 const limit=query.limit===undefined?25:Number(query.limit);
 if(query.limit!==undefined&&(!/^[1-9]\d*$/.test(query.limit)||!Number.isSafeInteger(limit)||limit>100))invalid("Invalid limit");
 const cursor=query.cursor?decodeAuditCursor(query.cursor):null;
 if(cursor&&(cursor.at<new Date(range.fromEpoch*1000)||cursor.at>=new Date(range.untilEpoch*1000)))invalid("Cursor outside selected date range");
 return {...range,operation,decision,cursor,limit};
}
export const SECURITY_FIELDS="_id occurredAt operation decision score reasons actorId requestId reference amountPaise";
export const buildSecurityQuery=f=>{
 const query={occurredAt:{$gte:new Date(f.fromEpoch*1000),$lt:new Date(f.untilEpoch*1000)}};
 for(const key of ["operation","decision"])if(f[key])query[key]=f[key];
 if(f.cursor)query.$or=[{occurredAt:{$lt:f.cursor.at}},{occurredAt:f.cursor.at,_id:{$lt:f.cursor.id}}];
 return query;
};
export function createSecurityQueryService(find){
 return {async list(f){
  const rows=await find(buildSecurityQuery(f),f.limit+1);
  const items=rows.slice(0,f.limit),hasNextPage=rows.length>f.limit;
  return {items:items.map(row=>({id:String(row._id),occurredAt:new Date(row.occurredAt).toISOString(),
   operation:row.operation,decision:row.decision,score:row.score,reasons:row.reasons,actorId:row.actorId??null,
   requestId:row.requestId??null,reference:row.reference??null,amountPaise:row.amountPaise??null})),
   range:{from:f.from,to:f.to,timezone:f.timezone},pagination:{limit:f.limit,hasNextPage,nextCursor:hasNextPage?encodeAuditCursor(items.at(-1)):null}};
 }};
}

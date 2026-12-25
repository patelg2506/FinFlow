import { encodeAuditCursor } from "../validations/auditLog.validation.js";
export const SAFE_AUDIT_FIELDS="_id requestId correlationId occurredAt action route method outcome httpStatus durationMs actorId actorRole effect targetType targetId change ipPrefix browser";
export function buildAuditQuery(filters){
  const query={occurredAt:{$gte:new Date(filters.fromEpoch*1000),$lt:new Date(filters.untilEpoch*1000)}};
  for(const key of ["action","outcome","actorId","requestId","correlationId"])if(filters[key])query[key]=filters[key];
  if(filters.cursor)query.$or=[{occurredAt:{$lt:filters.cursor.at}},{occurredAt:filters.cursor.at,_id:{$lt:filters.cursor.id}}];
  return query;
}
function dto(row){
  const item={id:String(row._id)};
  for(const key of SAFE_AUDIT_FIELDS.split(" ").slice(1))item[key]=key==="occurredAt"?new Date(row[key]).toISOString():row[key]??null;
  return item;
}
export function createAuditLogService(findRows){
  return {async list(filters){
    const rows=await findRows(buildAuditQuery(filters),filters.limit+1);
    const items=rows.slice(0,filters.limit),hasNextPage=rows.length>filters.limit;
    return {items:items.map(dto),range:{from:filters.from,to:filters.to,timezone:filters.timezone},
      pagination:{limit:filters.limit,hasNextPage,nextCursor:hasNextPage?encodeAuditCursor(items.at(-1)):null}};
  }};
}

import AuditLog from "../models/AuditLog.js";
import { createRequestAudit,createAuditWriter } from "../audit/auditCore.js";
const writer=createAuditWriter(event=>AuditLog.create(event));
export const requestAudit=createRequestAudit(writer.offer);
export const drainAuditWrites=timeoutMs=>writer.drain(timeoutMs);

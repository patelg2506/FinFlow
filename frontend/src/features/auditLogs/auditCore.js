import { presetRange,todayIST,validateRange } from "../analytics/analyticsDates.js";
export { presetRange,todayIST };
export const actions={
 REGISTER:"Registration",LOGIN:"Login",MFA_LOGIN_VERIFY:"2FA login verification",MFA_SETUP:"2FA setup",MFA_CONFIRM:"2FA enrollment",MFA_DISABLE:"2FA disabled",TRANSACTION_AUTHORIZE:"Transaction authorization",LOGOUT:"Logout",REFRESH:"Token refresh",
 WALLET_CREDIT:"Wallet credit",WALLET_DEBIT:"Wallet debit",TRANSFER:"Wallet transfer",
 BENEFICIARY_CREATE:"Beneficiary added",BENEFICIARY_UPDATE:"Beneficiary updated",BENEFICIARY_DELETE:"Beneficiary removed",
 ADMIN_STATUS_CHANGE:"Account status change",ADMIN_ROLE_CHANGE:"Account role change",
 TRANSACTION_EXPORT:"Transaction CSV export",STATEMENT_PDF:"Statement PDF export",STATEMENT_CSV:"Statement CSV export",
 ADMIN_REPORT_EXPORT:"Admin report export",ADMIN_AUDIT_VIEW:"Audit log access",ADMIN_SECURITY_VIEW:"Security dashboard access",
};
export const outcomes={SUCCESS:"Success",REPLAYED:"Replayed",DENIED:"Denied",FAILED:"Failed",ABORTED:"Aborted"};
export const effects={NONE:"No confirmed effect",USER_CREATED:"User created",AUTHENTICATED:"Session created",
 TOKEN_ROTATED:"Refresh token rotated",MFA_CHALLENGE_ISSUED:"Password verified; 2FA pending",MFA_SETUP_STARTED:"2FA setup initiated",MFA_ENABLED:"2FA enabled",MFA_DISABLED:"2FA disabled",TRANSACTION_AUTHORIZED:"Exact transaction authorized",SESSION_REVOKED:"Session revoked",NO_VERIFIED_SESSION:"No session revocation confirmed",
 LEDGER_COMMITTED:"Committed operation",LEDGER_REPLAYED:"Existing operation replayed",
 BENEFICIARY_CHANGED:"Beneficiary changed",USER_STATUS_CHANGED:"Status updated",USER_ROLE_CHANGED:"Role updated"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateAuditDraft(data,today=todayIST()){
 if(!/^20\d\d-\d\d-\d\d$/.test(data.from)||!/^20\d\d-\d\d-\d\d$/.test(data.to))return "Choose valid dates.";
 const dateError=validateRange(data,today);if(dateError)return dateError;
 if(data.action&&!Object.hasOwn(actions,data.action))return "Invalid action.";
 if(data.outcome&&!Object.hasOwn(outcomes,data.outcome))return "Invalid outcome.";
 if(!["actorId","requestId","correlationId"].includes(data.searchBy))return "Invalid search field.";
 const value=data.search.trim();
 if(value&&!(data.searchBy==="actorId"?/^[0-9a-f]{24}$/i:uuid).test(value))return "Enter a complete valid identifier.";
 return "";
}
export function auditParams(filter,cursor){
 const params={from:filter.from,to:filter.to,limit:25};
 if(filter.action)params.action=filter.action;
 if(filter.outcome)params.outcome=filter.outcome;
 if(filter.search.trim())params[filter.searchBy]=filter.search.trim().toLowerCase();
 if(cursor)params.cursor=cursor;
 return params;
}
export const auditTime=iso=>new Date(iso).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"medium",timeZone:"Asia/Kolkata"});
export const actionLabel=action=>actions[action]??"Unknown event";

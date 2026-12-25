export const validTotp=code=>typeof code==="string"&&/^\d{6}$/.test(code);
export const validRecovery=code=>typeof code==="string"&&/^[0-9A-F]{32}$/i.test(code.trim().replace(/-/g,""));
export const validateFactor=(method,code)=>method==="TOTP"?validTotp(code):method==="RECOVERY"?validRecovery(code):false;
export const loginDestination=user=>user?.role==="ADMIN"?(user.mfaEnabled?"/admin":"/settings/security"):user?.role==="USER"?"/dashboard":"/403";
export const mfaError=e=>e?.response?.data?.message||e?.message||"Unable to complete verification.";

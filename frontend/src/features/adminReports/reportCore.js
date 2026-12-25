import { presetRange, todayIST, validateRange } from "../analytics/analyticsDates.js";

export { presetRange, todayIST };
export function validateReportRange(range, today = todayIST()) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(range.from??"") || !/^20\d{2}-\d{2}-\d{2}$/.test(range.to??"")) return "Select valid dates.";
  if (!["auto","day","month"].includes(range.groupBy)) return "Invalid grouping.";
  return validateRange(range,today);
}
export function reportListParams(range,filters,page) {
  const params={ from:range.from,to:range.to };
  for (const k of ["direction","source","reference"]) {
    if (filters[k]?.trim()) params[k]=filters[k].trim().toLowerCase();
  }
  // Only the hex reference is lowercase; enums use exact uppercase.
  if(params.direction) params.direction=params.direction.toUpperCase();
  if(params.source) params.source=params.source.toUpperCase();
  if(page!==undefined) { params.page=page;params.limit=25; }
  return params;
}
export const validReference = value => !value.trim() || /^[0-9a-f-]{1,36}$/i.test(value.trim());
export const count = value => value==null ? "—" : new Intl.NumberFormat("en-IN").format(value);
export function adminMoney(paise) {
  if(paise==null) return "—";
  const digits=String(paise).padStart(3,"0");
  return "₹"+count(Number(digits.slice(0,-2)))+"."+digits.slice(-2);
}
export const sourceName = source => ({DEMO_TOPUP:"Wallet top-up",DEMO_SPEND:"Simulated spending",WALLET_TRANSFER:"Wallet transfer"}[source]??"Other activity");
export const rangeText = range => [range.from,range.to].map(date=>new Date(date+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})).join(" – ");
export const istTime = iso => new Date(iso).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});

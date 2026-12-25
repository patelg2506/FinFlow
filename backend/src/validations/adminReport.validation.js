import { parseAnalyticsFilters } from "./analytics.validation.js";

export const MAX_REPORT_PAGE = 1000;
const SOURCES = ["DEMO_TOPUP", "DEMO_SPEND", "WALLET_TRANSFER"];
const invalid = message => { throw Object.assign(new Error(message), { statusCode: 400 }); };
export function parseAdminReportFilters(query = {}, { mode = "overview", now = Date.now() } = {}) {
  if (!["overview", "list", "export"].includes(mode)) throw new Error("Unknown report mode");
  const allowed = mode === "overview" ? ["from", "to", "groupBy"] :
    ["from", "to", "direction", "source", "reference", ...(mode === "list" ? ["page", "limit"] : [])];
  if (!query || typeof query !== "object" || Array.isArray(query) ||
      Object.keys(query).some(k => !allowed.includes(k) || typeof query[k] !== "string")) {
    invalid("Invalid report query parameters");
  }
  const range = parseAnalyticsFilters(
    Object.fromEntries(["from","to","groupBy"].filter(k => query[k] !== undefined).map(k => [k, query[k]])), now);
  if (mode === "overview") return range;
  const direction = query.direction ?? "";
  const source = query.source ?? "";
  const reference = (query.reference ?? "").trim().toLowerCase();
  if (direction && !["CREDIT","DEBIT"].includes(direction)) invalid("Invalid direction");
  if (source && !SOURCES.includes(source)) invalid("Invalid source");
  if (reference && !/^[0-9a-f-]{1,36}$/.test(reference)) invalid("Search by transaction reference (hexadecimal UUID prefix)");
  const filters = { ...range, direction, source, reference };
  if (mode === "export") return filters;
  const integer = (value, fallback, max) => {
    if (value === undefined) return fallback;
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) invalid("Invalid page or limit");
    return Number(value);
  };
  return { ...filters, page: integer(query.page, 1, MAX_REPORT_PAGE), limit: integer(query.limit, 25, 100) };
}

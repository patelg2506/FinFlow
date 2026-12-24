import { istToday, parseAnalyticsFilters } from "./analytics.validation.js";

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function parseStatementFilters(query = {}, { exportMode = false, now = Date.now() } = {}) {
  const allowed = exportMode ? ["from", "to"] : ["from", "to", "page", "limit"];
  if (!query || typeof query !== "object" || Array.isArray(query) ||
      Object.keys(query).some(key => !allowed.includes(key) || typeof query[key] !== "string")) {
    throw invalid("Invalid statement query parameters");
  }
  if ((query.from === undefined) !== (query.to === undefined)) throw invalid("Supply both from and to dates");
  const today = istToday(now);
  const range = parseAnalyticsFilters({ from: query.from ?? today.slice(0, 7) + "-01", to: query.to ?? today }, now);
  const { groupBy: _groupBy, ...dates } = range;
  if (exportMode) return dates;
  const integer = (value, fallback, max) => {
    if (value === undefined) return fallback;
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) {
      throw invalid("Invalid page or limit");
    }
    return Number(value);
  };
  return { ...dates, page: integer(query.page, 1, 5000), limit: integer(query.limit, 25, 100) };
}

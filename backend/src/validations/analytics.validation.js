export const DAY_MS = 86_400_000;
export const IST_OFFSET_MS = 19_800_000;
export const MAX_RANGE_DAYS = 366;

function invalid(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

export function istToday(now = Date.now()) {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function calendarDay(value, field) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) {
    invalid(`${field} must be YYYY-MM-DD (2000–2099)`);
  }
  const ms = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) {
    invalid(`${field} is not a valid calendar date`);
  }
  return ms;
}

export function parseAnalyticsFilters(query, now = Date.now()) {
  const allowed = ["from", "to", "groupBy"];
  if (!query || typeof query !== "object" || Array.isArray(query) ||
      Object.keys(query).some(key => !allowed.includes(key) || typeof query[key] !== "string")) {
    invalid("Invalid analytics query parameters");
  }

  const today = istToday(now);
  if ((query.from === undefined) !== (query.to === undefined)) invalid("Supply both from and to dates");
  const to = query.to ?? today;
  const from = query.from ?? new Date(Date.parse(today + "T00:00:00Z") - 29 * DAY_MS).toISOString().slice(0, 10);
  const fromMs = calendarDay(from, "from");
  const toMs = calendarDay(to, "to");

  if (fromMs > toMs) invalid("From date cannot be after To date");
  if (to > today) invalid("To date cannot be in the future");
  const days = (toMs - fromMs) / DAY_MS + 1;
  if (days > MAX_RANGE_DAYS) invalid("Choose a date range of up to 366 days");

  const requested = query.groupBy ?? "auto";
  if (!["auto", "day", "month"].includes(requested)) invalid("groupBy must be auto, day or month");
  const groupBy = requested === "auto" ? (days > 62 ? "month" : "day") : requested;
  return {
    from, to, days, groupBy, timezone: "Asia/Kolkata",
    fromEpoch: (fromMs - IST_OFFSET_MS) / 1000,
    untilEpoch: (toMs + DAY_MS - IST_OFFSET_MS) / 1000,
  };
}

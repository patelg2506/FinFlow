// Dates represent calendar days in India (IST), inclusive on both ends.
const DAY_SECONDS = 86400;
const IST_SECONDS = 19800;

function badRequest(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

function dateStart(value, name) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) {
    badRequest(`${name} must be a valid YYYY-MM-DD date (2000–2099)`);
  }
  const ms = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) {
    badRequest(`${name} is not a valid calendar date`);
  }
  return ms / 1000 - IST_SECONDS;
}

function positiveInt(value, fallback, max, name) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) ||
      !Number.isSafeInteger(Number(value)) || Number(value) > max) {
    badRequest(`${name} must be an integer between 1 and ${max}`);
  }
  return Number(value);
}

export function parseTransactionFilters(query, { exportMode = false } = {}) {
  const keys = ["direction", "reference", "from", "to", ...(exportMode ? [] : ["page", "limit"])];
  for (const key of Object.keys(query)) {
    if (!keys.includes(key) || typeof query[key] !== "string") badRequest(`Invalid parameter: ${key}`);
  }
  const { direction, reference, from, to } = query;
  if (direction && !["CREDIT", "DEBIT"].includes(direction)) badRequest("Invalid transaction direction");
  if (reference && !/^[a-fA-F0-9-]{1,36}$/.test(reference)) {
    badRequest("Enter a valid transaction reference or reference prefix");
  }
  const fromEpoch = from ? dateStart(from, "from") : undefined;
  const untilEpoch = to ? dateStart(to, "to") + DAY_SECONDS : undefined;
  if (fromEpoch !== undefined && untilEpoch !== undefined && fromEpoch >= untilEpoch) {
    badRequest("From date cannot be after To date");
  }
  return {
    direction: direction || undefined,
    reference: reference?.toLowerCase() || undefined,
    fromEpoch, untilEpoch,
    page: positiveInt(query.page, 1, 10000, "page"),
    limit: positiveInt(query.limit, 10, 50, "limit"),
  };
}

export function parseReference(reference) {
  if (typeof reference !== "string" || !/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.test(reference)) {
    badRequest("Invalid transaction reference");
  }
  return reference.toLowerCase();
}

import { parseAmountPaise } from "../utils/walletMoney.js";

function badRequest(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

export function parseUuid(value, field = "reference") {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)) {
    badRequest(`Invalid ${field}; a UUID is required`);
  }
  return value.toLowerCase();
}

function strictObject(value, allowed) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => !allowed.includes(key))) {
    badRequest("Invalid request fields");
  }
}

export function parseTransfer(body, key) {
  strictObject(body, ["beneficiaryId", "amount"]);
  const beneficiaryId = parseUuid(body.beneficiaryId, "beneficiaryId");
  const idempotencyKey = parseUuid(key, "Idempotency-Key");
  let amountPaise;
  try { amountPaise = parseAmountPaise(typeof body.amount === "string" ? body.amount.trim() : body.amount); }
  catch (error) { badRequest(error.message); }
  return { beneficiaryId, amountPaise, key: idempotencyKey };
}

function integer(value, fallback, max, name) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) {
    badRequest("Invalid " + name);
  }
  return Number(value);
}

export function parseTransferFilters(query) {
  strictObject(query, ["direction", "page", "limit"]);
  if (query.direction !== undefined && !["", "SENT", "RECEIVED"].includes(query.direction)) {
    badRequest("Invalid transfer direction");
  }
  return {
    direction: query.direction || "",
    page: integer(query.page, 1, 10000, "page"),
    limit: integer(query.limit, 10, 50, "limit"),
  };
}

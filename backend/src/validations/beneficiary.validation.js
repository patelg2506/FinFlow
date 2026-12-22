// Validate explicitly and reject unknown fields; ownership always comes from the JWT.
function invalid(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

function strictObject(value, allowed) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => !allowed.includes(key))) {
    invalid("Invalid request fields");
  }
}

function nickname(value) {
  if (typeof value !== "string") invalid("Nickname is required");
  const result = value.trim();
  if ([...result].length < 2 || [...result].length > 60 || /[\u0000-\u001f\u007f-\u009f]/u.test(result)) {
    invalid("Nickname must contain 2–60 characters without control characters");
  }
  return result;
}

function email(value) {
  if (typeof value !== "string") invalid("Recipient email is required");
  const result = value.trim().toLowerCase();
  if (result.length > 254 || !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(result) ||
      /[\u0000-\u001f\u007f-\u009f]/u.test(result)) {
    invalid("Enter a valid FinFlow email address");
  }
  return result;
}

export function parseCreateBeneficiary(body) {
  strictObject(body, ["nickname", "email"]);
  return { nickname: nickname(body.nickname), email: email(body.email) };
}

export function parseUpdateBeneficiary(body) {
  strictObject(body, ["nickname"]);
  return { nickname: nickname(body.nickname) };
}

export function parseBeneficiaryId(value) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    invalid("Invalid beneficiary ID");
  }
  return value.toLowerCase();
}

function positiveInt(value, fallback, max, name) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) ||
      !Number.isSafeInteger(Number(value)) || Number(value) > max) invalid("Invalid " + name);
  return Number(value);
}

export function parseBeneficiaryFilters(query) {
  strictObject(query, ["search", "page", "limit"]);
  let search = "";
  if (query.search !== undefined) {
    if (typeof query.search !== "string" || [...query.search].length > 100 ||
        /[\u0000-\u001f\u007f-\u009f]/u.test(query.search)) invalid("Invalid search");
    search = query.search.trim().toLowerCase();
  }
  return {
    search, page: positiveInt(query.page, 1, 10000, "page"),
    limit: positiveInt(query.limit, 12, 50, "limit"),
  };
}

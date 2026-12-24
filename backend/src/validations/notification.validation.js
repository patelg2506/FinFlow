function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function parseNotificationFilters(query = {}) {
  if (Object.keys(query).some(key => !["page", "limit", "unread"].includes(key))) {
    throw invalid("Unsupported notification filter");
  }
  const integer = (value, fallback, max) => {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) {
      throw invalid("Invalid page or limit");
    }
    return Number(value);
  };
  if (query.unread !== undefined && !["true", "false"].includes(query.unread)) {
    throw invalid("unread must be true or false");
  }
  return { page: integer(query.page, 1, 10000), limit: integer(query.limit, 20, 50), unread: query.unread === "true" };
}

export function parseNotificationId(id) {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw invalid("Invalid notification ID");
  }
  return id.toLowerCase();
}

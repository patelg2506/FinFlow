const DAY_MS = 86400000;
const IST_OFFSET_MS = 19800000;

export function todayIST(now = Date.now()) {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function presetRange(days, now = Date.now()) {
  const to = todayIST(now);
  const from = new Date(Date.parse(to + "T00:00:00Z") - (days - 1) * DAY_MS).toISOString().slice(0, 10);
  return { from, to, groupBy: "auto" };
}

export function validateRange({ from, to }, today = todayIST()) {
  if (!from || !to) return "Choose both dates.";
  const start = Date.parse(from + "T00:00:00Z");
  const end = Date.parse(to + "T00:00:00Z");
  if (!Number.isFinite(start) || !Number.isFinite(end) ||
      new Date(start).toISOString().slice(0, 10) !== from ||
      new Date(end).toISOString().slice(0, 10) !== to) return "Choose valid dates.";
  if (from > to) return "From date cannot be after To date.";
  if (to > today) return "To date cannot be in the future.";
  if ((end - start) / DAY_MS + 1 > 366) return "Choose a range of up to 366 days.";
  return "";
}

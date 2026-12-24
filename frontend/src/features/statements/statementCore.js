const DAY_MS = 86400000, OFFSET = 19800000;
export function statementToday(now = Date.now()) {
  return new Date(now + OFFSET).toISOString().slice(0, 10);
}
export function monthRange(month, today = statementToday()) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month) || month > today.slice(0, 7)) return null;
  const first = month + "-01";
  const end = new Date(first + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const last = end.toISOString().slice(0, 10);
  return { from: first, to: last > today ? today : last };
}
export function validateStatementRange({ from, to }, today = statementToday()) {
  const parse = date => {
    if (typeof date !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(date)) return NaN;
    const value = Date.parse(date + "T00:00:00Z");
    return Number.isFinite(value) && new Date(value).toISOString().slice(0, 10) === date ? value : NaN;
  };
  const first = parse(from), last = parse(to);
  if (!Number.isFinite(first) || !Number.isFinite(last)) return "Select two valid dates.";
  if (first > last) return "From date must be on or before To date.";
  if (to > today) return "To date cannot be in the future.";
  if ((last - first) / DAY_MS + 1 > 366) return "Select a period of up to 366 days.";
  return "";
}
export function money(paise, currency = "INR") {
  if (paise === null || paise === undefined) return "—";
  // Preserve exact integer paise, even for large aggregate totals.
  const digits = String(paise).padStart(3, "0");
  const whole = Number(digits.slice(0, -2));
  const fraction = digits.slice(-2);
  return (currency === "INR" ? "₹" : currency + " ") + new Intl.NumberFormat("en-IN").format(whole) + "." + fraction;
}
export function entryLabel(source, direction) {
  if (source === "DEMO_TOPUP") return "Wallet top-up";
  if (source === "DEMO_SPEND") return "Simulated spending";
  if (source === "WALLET_TRANSFER") return direction === "CREDIT" ? "Money received" : "Money sent";
  return "Wallet activity";
}
export function statementFileName(range, extension) {
  return `FinFlow-statement-${range.from}-to-${range.to}.${extension}`;
}
export function displayDate(date) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
export function displayTime(iso) {
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

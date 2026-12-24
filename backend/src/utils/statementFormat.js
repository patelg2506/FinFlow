const OFFSET = 19800000;
export function dateTimeIST(iso) {
  return new Date(Date.parse(iso) + OFFSET).toISOString().replace("T", " ").slice(0, 23);
}
export function decimalMoney(paise) {
  // Backend inputs are non-negative safe integer paise.
  if (!Number.isSafeInteger(paise) || paise < 0) throw new Error("Invalid statement amount");
  const digits = String(paise).padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}
export function groupedMoney(paise) {
  const [whole, fraction] = decimalMoney(paise).split(".");
  if (whole.length <= 3) return whole + "." + fraction;
  return whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + whole.slice(-3) + "." + fraction;
}
export function sourceLabel(source, direction) {
  if (source === "DEMO_TOPUP") return "Wallet top-up";
  if (source === "DEMO_SPEND") return "Simulated spending";
  if (source === "WALLET_TRANSFER") return direction === "CREDIT" ? "Money received" : "Money sent";
  return "Wallet activity";
}
export function statementFilename(range, extension) {
  return `FinFlow-statement-${range.from}-to-${range.to}.${extension}`;
}

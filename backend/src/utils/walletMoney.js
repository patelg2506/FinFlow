export const MIN_TOP_UP_PAISE = 100;           // ₹1
export const MAX_TOP_UP_PAISE = 5_000_000;     // ₹50,000
export const MAX_BALANCE_PAISE = 100_000_000;  // ₹10,00,000

// Amounts arrive as decimal strings; never use parseFloat * 100 for money.
export function parseAmountPaise(value) {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,6})(\.\d{1,2})?$/.test(value)) {
    throw new Error("Enter a valid INR amount with up to two decimals.");
  }

  const [whole, fraction = ""] = value.split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));

  if (paise < MIN_TOP_UP_PAISE || paise > MAX_TOP_UP_PAISE) {
    throw new Error("Amount must be between ₹1 and ₹50,000.");
  }

  return paise;
}

export function safeDbInteger(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error("Invalid or unsafe database integer");
  }
  return number;
}

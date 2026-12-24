export const notificationTitle = type =>
  type === "TRANSFER_RECEIVED" ? "Money received" : type === "TRANSFER_SENT" ? "Money sent" : "Wallet activity";

export const notificationMoney = paise => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR",
}).format(paise / 100);

export const badgeLabel = count => count > 99 ? "99+" : String(count ?? 0);

export function resolveSocketOrigin(apiBase, browserOrigin) {
  return new URL(apiBase, browserOrigin).origin;
}

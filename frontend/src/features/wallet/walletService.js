import apiClient from "../../services/apiClient";

export async function getWallet(signal) {
  const response = await apiClient.get("/wallet/me", { signal });
  return response.data.data;
}

export async function getWalletTransactions(page = 1, signal) {
  const response = await apiClient.get("/wallet/transactions", {
    params: { page, limit: 10 },
    signal,
  });
  return response.data;
}

export async function addMoney(amount, idempotencyKey) {
  const response = await apiClient.post(
    "/wallet/add-money",
    { amount },
    { headers: { "Idempotency-Key": idempotencyKey } }
  );

  return response.data;
}

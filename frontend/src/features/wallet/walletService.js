import { authorizeWalletRequest } from "../mfa/mfaService";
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

export async function addMoney(amount, idempotencyKey, code) {
  const headers = await authorizeWalletRequest({operation:"TOPUP",amount,key:idempotencyKey,code});
  const response = await apiClient.post(
    "/wallet/add-money",
    { amount },
    { headers }
  );

  return response.data;
}

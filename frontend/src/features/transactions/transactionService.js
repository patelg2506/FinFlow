import { authorizeWalletRequest } from "../mfa/mfaService";
import apiClient from "../../services/apiClient";

export async function getTransactions(filters, page, signal) {
  const response = await apiClient.get("/transactions", {
    params: { ...filters, page, limit: 10 }, signal,
  });
  return response.data;
}

export async function getTransaction(reference, signal) {
  const response = await apiClient.get(`/transactions/${encodeURIComponent(reference)}`, { signal });
  return response.data.data;
}

export async function debitTransaction(amount, key, code) {
  const headers = await authorizeWalletRequest({operation:"DEBIT",amount,key,code});
  const response = await apiClient.post("/transactions/debit", { amount }, {
    headers,
  });
  return response.data;
}

export async function exportStatement(filters) {
  const response = await apiClient.get("/transactions/export", {
    params: filters, responseType: "blob",
  });
  return response.data;
}

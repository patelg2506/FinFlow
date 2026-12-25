import { authorizeWalletRequest } from "../mfa/mfaService";
import apiClient from "../../services/apiClient";

export async function submitTransfer(request, code) {
  const headers = await authorizeWalletRequest({operation:"TRANSFER",amount:request.amount,key:request.key,beneficiaryId:request.beneficiaryId,code});
  const response = await apiClient.post("/transfers",
    { beneficiaryId: request.beneficiaryId, amount: request.amount },
    { headers });
  return response.data.data;
}

export async function getTransfers({ direction = "", page = 1, limit = 10 }, signal) {
  const response = await apiClient.get("/transfers", { params: { direction, page, limit }, signal });
  return response.data;
}

export async function getTransfer(reference, signal) {
  const response = await apiClient.get(`/transfers/${encodeURIComponent(reference)}`, { signal });
  return response.data.data;
}

export async function getTransferByKey(key) {
  const response = await apiClient.get(`/transfers/by-key/${encodeURIComponent(key)}`);
  return response.data.data;
}

import apiClient from "../../services/apiClient";

export async function getBeneficiaries({ search = "", page = 1, limit = 12 } = {}, signal) {
  const response = await apiClient.get("/beneficiaries", {
    params: { search, page, limit }, signal,
  });
  return response.data;
}

export async function getBeneficiary(id, signal) {
  const response = await apiClient.get(`/beneficiaries/${encodeURIComponent(id)}`, { signal });
  return response.data.data;
}

export async function addBeneficiary(data) {
  const response = await apiClient.post("/beneficiaries", data);
  return response.data;
}

export async function updateBeneficiary(id, nickname) {
  const response = await apiClient.patch(`/beneficiaries/${encodeURIComponent(id)}`, { nickname });
  return response.data;
}

export async function deleteBeneficiary(id) {
  const response = await apiClient.delete(`/beneficiaries/${encodeURIComponent(id)}`);
  return response.data;
}

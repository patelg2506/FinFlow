import apiClient from "../../services/apiClient";
import { statementFileName } from "./statementCore";

export async function getStatement(range, page, signal) {
  const result = await apiClient.get("/statements", { params: { ...range, page, limit: 25 }, signal });
  return result.data.data;
}

export async function getStatementFile(range, type, signal) {
  if (!["pdf", "csv"].includes(type)) throw new Error("Unsupported export type");
  const result = await apiClient.get(`/statements/${type}`, {
    params: range, responseType: "blob", signal, timeout: 60000,
  });
  // No cross-origin access to Content-Disposition required: use validated selected dates.
  const expected = type === "pdf" ? "application/pdf" : "text/csv";
  const contentType = result.headers?.["content-type"] || result.data?.type || "";
  if (!(result.data instanceof Blob) || !contentType.toLowerCase().startsWith(expected)) {
    throw new Error("Server did not return the requested statement file");
  }
  return { blob: result.data, filename: statementFileName(range, type) };
}

export function downloadBlob({ blob, filename }) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor);
  try { anchor.click(); }
  finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

export async function statementError(error) {
  const payload = error.response?.data;
  if (payload instanceof Blob) {
    try {
      const body = JSON.parse(await payload.text());
      if (typeof body.message === "string") return body.message;
    } catch { /* Fall back to controlled error. */ }
  }
  if (typeof payload?.message === "string") return payload.message;
  return error.code === "ECONNABORTED" ? "Statement request timed out. Try a shorter date range." :
    error.response ? "Unable to load statement. Try again." : "Unable to complete the request. Check your connection.";
}

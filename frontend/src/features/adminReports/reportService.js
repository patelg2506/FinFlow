import apiClient from "../../services/apiClient";
import { downloadBlob, statementError } from "../statements/statementService";
export { statementError as reportError };
export async function getAdminOverview(range,signal) {
  return (await apiClient.get("/admin/reports/overview",{params:range,signal})).data.data;
}
export async function getAdminTransactions(params,signal) {
  return (await apiClient.get("/admin/reports/transactions",{params,signal})).data.data;
}
export async function exportAdminTransactions(params,signal) {
  const result=await apiClient.get("/admin/reports/transactions/csv",{params,signal,responseType:"blob",timeout:60000});
  const type=result.headers?.["content-type"]||result.data?.type||"";
  if(!(result.data instanceof Blob)||!type.toLowerCase().startsWith("text/csv")) throw new Error("Invalid CSV response");
  if(!signal.aborted) downloadBlob({blob:result.data,filename:`FinFlow-admin-ledger-${params.from}-to-${params.to}.csv`});
}

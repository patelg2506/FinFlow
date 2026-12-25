import apiClient from "../../services/apiClient";
export async function getAuditLogs(params,signal){
 return (await apiClient.get("/admin/audit-logs",{params,signal})).data.data;
}

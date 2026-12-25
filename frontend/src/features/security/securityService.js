import apiClient from "../../services/apiClient";
export async function fetchSecurityEvents(params,signal){
 return (await apiClient.get("/admin/security/events",{params,signal})).data.data;
}

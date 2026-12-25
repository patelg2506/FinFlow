import apiClient from "../../services/apiClient";
const call=async(path,body)=>(await apiClient.post("/auth/2fa"+path,body)).data.data;
export const fetchMfaStatus=async signal=>(await apiClient.get("/auth/2fa/status",{signal})).data.data;
export const startMfa=password=>call("/setup",{password});
export const confirmMfa=(setupId,code)=>call("/confirm",{setupId,code});
export const disableMfa=(password,method,code)=>call("/disable",{password,method,code});
export const verifyMfaLogin=(challengeToken,method,code)=>call("/login/verify",{challengeToken,method,code});
export async function authorizeWalletRequest({operation,amount,key,beneficiaryId,code}){
 try{
  const {authorizationToken}=await call("/transaction/authorize",{operation,amount,idempotencyKey:key,...(beneficiaryId?{beneficiaryId}:{}),code});
  if(!authorizationToken)throw Error("Transaction authorization was not received");
  return {"Idempotency-Key":key,"X-Transaction-Authorization":authorizationToken};
 }catch(error){error.authorizationPhase=true;throw error;}
}

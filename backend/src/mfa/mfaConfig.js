import "../config/env.js";
import {readMfaKey,createMfaCrypto} from "./mfaCore.js";
// Required key is separate from JWT secrets. Fail closed on missing/invalid configuration.
export const mfaCrypto=createMfaCrypto(readMfaKey(process.env.MFA_MASTER_KEY));

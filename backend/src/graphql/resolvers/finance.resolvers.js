import { GraphQLError, GraphQLScalarType } from "graphql";
import { mysqlPool } from "../../config/mysql.js";
import { env } from "../../config/env.js";
import { createWalletService } from "../../services/wallet.service.js";
import { createTransactionService } from "../../services/transaction.service.js";
import { createBeneficiaryService } from "../../services/beneficiary.service.js";
import { createTransferService } from "../../services/transfer.service.js";
import { createFinanceQueryResolvers, safeInteger } from "./finance.core.js";

const graphError = (message, code) => new GraphQLError(message, { extensions: { code } });
// Read-only adapters; no mutation resolver exposes these write methods.
const readOnly = () => { throw new Error("Writes are not enabled in the GraphQL API"); };

export const financeResolvers = {
  SafeInteger: new GraphQLScalarType({
    name: "SafeInteger",
    description: "Non-negative JSON integer up to Number.MAX_SAFE_INTEGER",
    serialize: safeInteger,
    parseValue: () => { throw graphError("SafeInteger is output-only", "BAD_USER_INPUT"); },
    parseLiteral: () => { throw graphError("SafeInteger is output-only", "BAD_USER_INPUT"); },
  }),
  Query: createFinanceQueryResolvers({
    wallet: createWalletService(mysqlPool),
    transactions: createTransactionService(mysqlPool),
    beneficiaries: createBeneficiaryService(mysqlPool, readOnly),
    transfers: createTransferService(mysqlPool, readOnly),
    simulationEnabled: ["development", "test"].includes(env.NODE_ENV),
    graphError,
    // Avoid recording private input or DB error payloads in GraphQL response/log.
    logUnexpected: () => console.error("Financial GraphQL resolver failed"),
  }),
};

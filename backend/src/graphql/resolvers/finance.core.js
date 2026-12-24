import { parseTransactionFilters, parseReference } from "../../validations/transaction.validation.js";
import { parseBeneficiaryFilters, parseBeneficiaryId } from "../../validations/beneficiary.validation.js";
import { parseTransferFilters, parseUuid } from "../../validations/transfer.validation.js";

const errorCodes = {
  400: "BAD_USER_INPUT", 401: "UNAUTHENTICATED", 403: "FORBIDDEN",
  404: "NOT_FOUND", 409: "CONFLICT", 429: "TOO_MANY_REQUESTS",
  503: "SERVICE_UNAVAILABLE",
};

// Existing REST validators receive strings. GraphQL already validates input types;
// normalize optional nulls and numeric pagination arguments before reusing them.
export function toRestQuery(args) {
  return Object.fromEntries(Object.entries(args).filter(([, value]) => value != null)
    .map(([key, value]) => [key, String(value)]));
}

export function safeInteger(value) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Invalid safe integer");
  }
  return value;
}

// Dependency injection allows contract tests without loading SQL, MongoDB or Apollo.
export function createFinanceQueryResolvers({ wallet, transactions, beneficiaries, transfers,
  simulationEnabled, graphError, logUnexpected = () => {} }) {
  function requireUser(context) {
    const user = context?.user;
    if (typeof user?.id !== "string" || !user.id) {
      throw graphError("Authentication required. Please log in.", "UNAUTHENTICATED");
    }
    if (!["USER", "ADMIN"].includes(user.role)) {
      throw graphError("You do not have permission to access this resource.", "FORBIDDEN");
    }
    return user.id;
  }

  function protectedQuery(callback) {
    return async (_parent, args, context) => {
      const userId = requireUser(context);
      try {
        return await callback(userId, args);
      } catch (error) {
        const code = errorCodes[error?.statusCode];
        if (code) throw graphError(error.message, code);
        logUnexpected(error);
        // Don't disclose SQL queries, database errors, stack traces or secrets.
        throw graphError("Internal server error", "INTERNAL_SERVER_ERROR");
      }
    };
  }

  return {
    myWallet: protectedQuery(async userId => {
      const data = await wallet.getWallet(userId);
      return { ...data, createdAt: new Date(data.createdAt).toISOString(), simulationEnabled };
    }),
    myTransactions: protectedQuery(async (userId, args) => {
      const data = await transactions.list(userId, parseTransactionFilters(toRestQuery(args)));
      return { items: data.transactions, pagination: data.pagination };
    }),
    myTransaction: protectedQuery((userId, args) => transactions.getByReference(userId, parseReference(args.reference))),
    myBeneficiaries: protectedQuery(async (userId, args) => {
      const data = await beneficiaries.list(userId, parseBeneficiaryFilters(toRestQuery(args)));
      return { items: data.beneficiaries, pagination: data.pagination };
    }),
    myBeneficiary: protectedQuery((userId, args) => beneficiaries.getById(userId, parseBeneficiaryId(args.id))),
    myTransfers: protectedQuery(async (userId, args) => {
      const data = await transfers.list(userId, parseTransferFilters(toRestQuery(args)));
      return { items: data.transfers, pagination: data.pagination };
    }),
    myTransfer: protectedQuery((userId, args) => transfers.getByReference(userId, parseUuid(args.reference))),
    myTransferByKey: protectedQuery((userId, args) => transfers.getByKey(userId, parseUuid(args.key, "Idempotency-Key"))),
  };
}

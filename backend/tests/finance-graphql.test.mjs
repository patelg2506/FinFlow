import test from "node:test";
import assert from "node:assert/strict";
import { createFinanceQueryResolvers, safeInteger, toRestQuery } from "../src/graphql/resolvers/finance.core.js";
import { isWithinQueryBudget } from "../src/graphql/queryBudget.core.js";

const USER = "aaaaaaaaaaaaaaaaaaaaaaaa";
const REF = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const KEY = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";
const context = { user: { id: USER, role: "USER" } };
const pagination = { page: 1, limit: 10, hasPreviousPage: false, hasNextPage: false };

function fixture({ fail = null } = {}) {
  const calls = [];
  let logged = false;
  const wrap = (name, result) => async (id, args) => {
    calls.push({ name, id, args });
    if (fail) throw fail;
    return result;
  };
  const walletData = { id: REF, currency: "INR", balancePaise: 74950, totalCreditedPaise: 3000000000,
    totalDebitedPaise: 2999925050, transactionCount: 2, createdAt: new Date("2026-12-22T00:00:00Z") };
  const ledger = { reference: REF, direction: "DEBIT", source: "WALLET_TRANSFER",
    currency: "INR", status: "SUCCESS", amountPaise: 25050, balanceAfterPaise: 74950, createdAt: "2026-12-22T00:00:00Z" };
  const beneficiary = { id: REF, nickname: "Priya", email: "recipient@example.com", createdAt: "2026-12-22T00:00:00Z", updatedAt: "2026-12-22T00:00:00Z" };
  const transfer = { reference: REF, direction: "SENT", counterparty: "Priya", recipientEmail: "recipient@example.com", amountPaise: 25050,
    currency: "INR", status: "SUCCESS", balanceAfterPaise: 74950, ledgerReference: KEY, createdAt: "2026-12-22T00:00:00Z" };
  const resolvers = createFinanceQueryResolvers({
    wallet: { getWallet: wrap("wallet", walletData) },
    transactions: { list: wrap("transactions", { transactions: [ledger], pagination }), getByReference: wrap("transaction", ledger) },
    beneficiaries: { list: wrap("beneficiaries", { beneficiaries: [beneficiary], pagination }), getById: wrap("beneficiary", beneficiary) },
    transfers: { list: wrap("transfers", { transfers: [transfer], pagination }), getByReference: wrap("transfer", transfer), getByKey: wrap("transferByKey", transfer) },
    simulationEnabled: true,
    graphError: (message, code) => Object.assign(new Error(message), { extensions: { code } }),
    logUnexpected: () => { logged = true; },
  });
  return { resolvers, calls, logged: () => logged, walletData, ledger, beneficiary, transfer };
}

test("all eight private resolvers reject missing authentication before any service call", async () => {
  const { resolvers, calls } = fixture();
  assert.equal(Object.keys(resolvers).length, 8);
  for (const resolve of Object.values(resolvers)) {
    await assert.rejects(resolve(null, {}, { user: null }), { extensions: { code: "UNAUTHENTICATED" } });
  }
  assert.deepEqual(calls, []);
});

test("unsupported role is forbidden before any service call", async () => {
  const { resolvers, calls } = fixture();
  await assert.rejects(resolvers.myWallet(null, {}, { user: { id: USER, role: "GUEST" } }), { extensions: { code: "FORBIDDEN" } });
  assert.deepEqual(calls, []);
});

test("USER and ADMIN both use their own authenticated ID", async () => {
  const { resolvers, calls } = fixture();
  await resolvers.myWallet(null, {}, context);
  const adminId = "bbbbbbbbbbbbbbbbbbbbbbbb";
  await resolvers.myWallet(null, {}, { user: { id: adminId, role: "ADMIN" } });
  assert.deepEqual(calls.map(call => call.id), [USER, adminId]);
});

test("wallet normalizes timestamp, includes simulation flag and preserves large totals", async () => {
  const { resolvers } = fixture();
  const data = await resolvers.myWallet(null, {}, context);
  assert.equal(data.createdAt, "2026-12-22T00:00:00.000Z");
  assert.equal(data.simulationEnabled, true);
  assert.equal(data.totalCreditedPaise, 3000000000);
  assert.equal(safeInteger(data.totalCreditedPaise), 3000000000);
});

test("safe scalar supports safe non-negative integers only", () => {
  for (const n of [0, 1, 3000000000, Number.MAX_SAFE_INTEGER]) assert.equal(safeInteger(n), n);
  for (const n of [-1, 1.2, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, "1", null]) assert.throws(() => safeInteger(n));
});

test("GraphQL nullable inputs and integer arguments are normalized for REST validation", () => {
  assert.deepEqual(toRestQuery({ page: 1, limit: 10, direction: null, search: "x" }),
    { page: "1", limit: "10", search: "x" });
});

test("ledger query passes owner and parsed IST date boundaries, returns page shape", async () => {
  const { resolvers, calls, ledger } = fixture();
  const result = await resolvers.myTransactions(null, { direction: "DEBIT", page: 2, limit: 10, reference: "AAAA", from: "2026-12-22", to: "2026-12-22" }, context);
  assert.deepEqual(result, { items: [ledger], pagination });
  assert.equal(calls[0].id, USER);
  assert.deepEqual(calls[0].args, { direction: "DEBIT", reference: "aaaa", page: 2, limit: 10,
    fromEpoch: Date.parse("2026-12-21T18:30:00Z") / 1000, untilEpoch: Date.parse("2026-12-22T18:30:00Z") / 1000 });
});

test("invalid date, page and limit produce BAD_USER_INPUT before DB call", async () => {
  const { resolvers, calls } = fixture();
  for (const args of [{ from: "2026-02-30" }, { page: 0 }, { limit: 51 }, { from: "2026-12-22", to: "2026-12-21" }]) {
    await assert.rejects(resolvers.myTransactions(null, args, context), { extensions: { code: "BAD_USER_INPUT" } });
  }
  assert.deepEqual(calls, []);
});

test("reference detail validation normalizes UUID and scopes to user", async () => {
  const { resolvers, calls } = fixture();
  await resolvers.myTransaction(null, { reference: REF.toUpperCase() }, context);
  assert.deepEqual(calls[0], { name: "transaction", id: USER, args: REF });
  await assert.rejects(resolvers.myTransaction(null, { reference: "bad" }, context), { extensions: { code: "BAD_USER_INPUT" } });
});

test("beneficiary search and detail reuse owner-scoped service methods", async () => {
  const { resolvers, calls, beneficiary } = fixture();
  const result = await resolvers.myBeneficiaries(null, { search: " PRIYA ", page: 1, limit: 12 }, context);
  assert.deepEqual(result.items, [beneficiary]);
  assert.deepEqual(calls[0], { name: "beneficiaries", id: USER, args: { search: "priya", page: 1, limit: 12 } });
  await resolvers.myBeneficiary(null, { id: REF }, context);
  assert.deepEqual(calls[1], { name: "beneficiary", id: USER, args: REF });
});

test("transfer list, receipt and idempotency lookup all use authenticated user ID", async () => {
  const { resolvers, calls, transfer } = fixture();
  const result = await resolvers.myTransfers(null, { direction: "SENT", page: 1 }, context);
  assert.deepEqual(result.items, [transfer]);
  assert.deepEqual(calls[0], { name: "transfers", id: USER, args: { direction: "SENT", page: 1, limit: 10 } });
  await resolvers.myTransfer(null, { reference: REF }, context);
  await resolvers.myTransferByKey(null, { key: KEY }, context);
  assert.deepEqual(calls.slice(1), [{ name: "transfer", id: USER, args: REF }, { name: "transferByKey", id: USER, args: KEY }]);
});

test("foreign or unknown record errors map to NOT_FOUND", async () => {
  const { resolvers } = fixture({ fail: Object.assign(new Error("Transfer not found"), { statusCode: 404 }) });
  await assert.rejects(resolvers.myTransfer(null, { reference: REF }, context), { extensions: { code: "NOT_FOUND" } });
});

test("unexpected SQL error is masked and logged generically", async () => {
  const { resolvers, logged } = fixture({ fail: new Error("SQL connection password private") });
  await assert.rejects(resolvers.myWallet(null, {}, context), { message: "Internal server error", extensions: { code: "INTERNAL_SERVER_ERROR" } });
  assert.equal(logged(), true);
});

const field = (name, children = []) => ({ kind: "Field", name: { value: name }, ...(children.length ? { selectionSet: { selections: children } } : {}) });
const spread = name => ({ kind: "FragmentSpread", name: { value: name } });
const op = (...selections) => ({ selectionSet: { selections } });
const fragment = (name, ...selections) => ({ kind: "FragmentDefinition", name: { value: name }, selectionSet: { selections } });

test("normal combined queries fit the selection budget", () => {
  assert.equal(isWithinQueryBudget(op(field("myWallet", [field("balancePaise")]), field("myTransactions", [field("items", [field("reference")])])), { definitions: [] }), true);
});

test("root aliases cannot bypass the query budget", () => {
  const selections = Array.from({ length: 13 }, (_, i) => ({ ...field("myWallet"), alias: { value: "alias" + i } }));
  assert.equal(isWithinQueryBudget(op(...selections), { definitions: [] }), false);
});

test("expanded fragments count toward root budget", () => {
  const definitions = [fragment("A", field("myWallet"), field("myTransfers"))];
  assert.equal(isWithinQueryBudget(op(...Array(7).fill(spread("A"))), { definitions }), false);
});

test("selection limit also bounds nested/repeated expansions", () => {
  assert.equal(isWithinQueryBudget(op(field("myWallet", Array(501).fill(field("balancePaise")))), { definitions: [] }), false);
});

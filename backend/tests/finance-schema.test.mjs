// These integration-style schema tests run when the project's graphql package
// is installed. They use graphql-js execution, not a live Apollo/DB server.
import test from "node:test";
import assert from "node:assert/strict";
import { financeTypeDefs } from "../src/graphql/typeDefs/finance.typeDefs.js";
import { createFinanceQueryResolvers } from "../src/graphql/resolvers/finance.core.js";

let graphqlApi;
try { graphqlApi = await import("graphql"); }
catch (error) { if (error.code !== "ERR_MODULE_NOT_FOUND") throw error; }
const skip = graphqlApi ? false : "Install existing backend dependencies (graphql)";

function setup() {
  const { buildSchema, GraphQLError, graphql } = graphqlApi;
  const schema = buildSchema("type Query { serverInfo: String! }\n" + financeTypeDefs);
  const user = { id: "aaaaaaaaaaaaaaaaaaaaaaaa", role: "USER" };
  const resolvers = createFinanceQueryResolvers({
    wallet: { async getWallet(id) { assert.equal(id, user.id); return {
      id: "wallet", currency: "INR", balancePaise: 100000, totalCreditedPaise: 3000000000,
      totalDebitedPaise: 2999900000, transactionCount: 10, createdAt: new Date(),
    }; } },
    transactions: {
      async list(id, args) { assert.equal(id, user.id); return { transactions: [], pagination: { page: args.page, limit: args.limit, hasPreviousPage: false, hasNextPage: false } }; },
      async getByReference() { throw Object.assign(new Error("Transaction not found"), { statusCode: 404 }); },
    },
    beneficiaries: {}, transfers: {}, simulationEnabled: true,
    graphError: (message, code) => new GraphQLError(message, { extensions: { code } }),
  });
  const rootValue = { serverInfo: () => "RUNNING", ...Object.fromEntries(Object.entries(resolvers).map(([name, resolver]) => [name, (args, ctx, info) => resolver(null, args, ctx, info)])) };
  const run = (source, contextValue = { user }, variableValues) => graphql({ schema, source, rootValue, contextValue, variableValues });
  return { run };
}

test("schema executes wallet and paginated ledger in one operation", { skip }, async () => {
  const { run } = setup();
  const result = await run("query Test($page:Int!) { myWallet { balancePaise totalCreditedPaise } myTransactions(page:$page){items{reference} pagination{page limit}} }", undefined, { page: 2 });
  assert.equal(result.errors, undefined);
  assert.equal(result.data.myWallet.totalCreditedPaise, 3000000000);
  assert.equal(result.data.myTransactions.pagination.page, 2);
});

test("public query remains accessible, private query requires login", { skip }, async () => {
  const { run } = setup();
  assert.equal((await run("{serverInfo}", {})).data.serverInfo, "RUNNING");
  const result = await run("{myWallet {balancePaise}}", {});
  assert.equal(result.errors[0].extensions.code, "UNAUTHENTICATED");
});

test("GraphQL rejects client-supplied owner argument", { skip }, async () => {
  const { run } = setup();
  const result = await run('{myWallet(userId:"other") {balancePaise}}');
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0].message, /Unknown argument/);
});

test("nullable detail returns a NOT_FOUND GraphQL error without exposing foreign record", { skip }, async () => {
  const { run } = setup();
  const result = await run('{serverInfo myTransaction(reference:"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa"){reference}}');
  assert.equal(result.data.serverInfo, "RUNNING");
  assert.equal(result.data.myTransaction, null);
  assert.equal(result.errors[0].extensions.code, "NOT_FOUND");
});

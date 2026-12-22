import test from "node:test";
import assert from "node:assert/strict";
import { parseTransactionFilters, parseReference } from "../src/validations/transaction.validation.js";
import { createTransactionService, MAX_EXPORT_ROWS } from "../src/services/transaction.service.js";
import { transactionsToCsv } from "../src/utils/transactionCsv.js";

const REF = "e2777a32-a21c-4ba0-a928-a5a5c07d5e5b";
const row = {
  reference: REF, direction: "DEBIT", source: "DEMO_SPEND", currency: "INR",
  amount_paise: "12345", balance_after_paise: "87655", created_epoch: "1797900300.123",
};

test("date filters cover full IST calendar days inclusive of end date", () => {
  const result = parseTransactionFilters({ from: "2026-12-22", to: "2026-12-22" });
  assert.equal(result.fromEpoch, Date.parse("2026-12-21T18:30:00Z") / 1000);
  assert.equal(result.untilEpoch, Date.parse("2026-12-22T18:30:00Z") / 1000);
});

test("invalid days, reverse ranges, injection, disallowed fields and malformed pagination reject", () => {
  for (const params of [
    { from: "2026-02-30" }, { to: "2025-02-29" }, { from: "2026-12-22", to: "2026-12-21" },
    { reference: "%' OR 1=1" }, { direction: "credit" }, { limit: "51" }, { page: "0" },
    { page: ["1", "2"] }, { page: "1e2" }, { userId: "someone else" },
  ]) assert.throws(() => parseTransactionFilters(params), { statusCode: 400 });
  assert.throws(() => parseTransactionFilters({ page: "2" }, { exportMode: true }), { statusCode: 400 });
});

test("valid leap day accepted, UUID normalized and invalid reference rejected", () => {
  assert.doesNotThrow(() => parseTransactionFilters({ from: "2028-02-29" }));
  assert.equal(parseReference(REF.toUpperCase()), REF);
  assert.throws(() => parseReference("foreign"), { statusCode: 400 });
});

test("all list filters are parameterized; result is owner-scoped and paginated", async () => {
  const filter = parseTransactionFilters({ direction: "DEBIT", reference: "E277", from: "2026-12-22",
    to: "2026-12-22", page: "2", limit: "1" });
  const service = createTransactionService({
    async query(sql, params) {
      assert.match(sql, /WHERE w.user_id = \? AND t.direction = \? AND t.reference LIKE \? AND t.created_at >= FROM_UNIXTIME\(\?\) AND t.created_at < FROM_UNIXTIME\(\?\)/);
      assert.match(sql, /ORDER BY t.id DESC LIMIT \? OFFSET \?/);
      assert.deepEqual(params, ["owner", "DEBIT", "e277%", filter.fromEpoch, filter.untilEpoch, 2, 1]);
      return [[row, row]];
    },
  });
  const result = await service.list("owner", filter);
  assert.equal(result.transactions.length, 1);
  assert.equal(result.transactions[0].status, "SUCCESS");
  assert.equal(result.transactions[0].amountPaise, 12345);
  assert.equal(result.transactions[0].createdAt, new Date(1797900300123).toISOString());
  assert.deepEqual(result.pagination, { page: 2, limit: 1, hasPreviousPage: true, hasNextPage: true });
});

test("detail query requires the authenticated owner; other owner gets 404", async () => {
  const service = createTransactionService({
    async execute(sql, params) {
      assert.match(sql, /WHERE w.user_id = \? AND t.reference = \?/);
      assert.equal(params[1], REF);
      return [params[0] === "owner" ? [row] : []];
    },
  });
  assert.equal((await service.getByReference("owner", REF)).reference, REF);
  await assert.rejects(service.getByReference("other-user", REF), { statusCode: 404 });
});

test("export uses all applied filters, stays owner-scoped, and requests an extra row", async () => {
  const service = createTransactionService({
    async query(sql, params) {
      assert.match(sql, /WHERE w.user_id = \? AND t.direction = \?/);
      assert.deepEqual(params, ["owner", "DEBIT", MAX_EXPORT_ROWS + 1]);
      return [[row]];
    },
  });
  const result = await service.exportRows("owner", parseTransactionFilters({ direction: "DEBIT" }, { exportMode: true }));
  assert.equal(result.length, 1);
  assert.equal(result[0].reference, REF);
});

test("oversized export rejects instead of silently truncating", async () => {
  const service = createTransactionService({ async query() { return [Array(MAX_EXPORT_ROWS + 1).fill(row)]; } });
  await assert.rejects(service.exportRows("owner", {}), { statusCode: 400 });
});

test("CSV includes headers, exact decimal values and neutralizes formula prefixes", () => {
  const csv = transactionsToCsv([{ reference: REF, direction: "DEBIT", source: '=1+1,"x"',
    status: "SUCCESS", currency: "INR", amountPaise: 12345, balanceAfterPaise: 87655,
    createdAt: "2026-12-22T00:00:00Z" }]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"Amount"'));
  assert.ok(csv.includes('"123.45","876.55"'));
  assert.ok(csv.includes('"\'=1+1,""x"""'));
  assert.equal(transactionsToCsv([]).trim().split("\r\n").length, 1);
});

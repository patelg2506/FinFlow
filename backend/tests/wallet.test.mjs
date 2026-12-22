import test from "node:test";
import assert from "node:assert/strict";
import { parseAmountPaise, MAX_BALANCE_PAISE } from "../src/utils/walletMoney.js";
import { createWalletService } from "../src/services/wallet.service.js";

test("parses INR strings to exact integer paise", () => {
  for (const [amount, expected] of [
    ["1", 100], ["1.01", 101], ["499.99", 49999],
    ["2000.5", 200050], ["50000.00", 5000000],
  ]) assert.equal(parseAmountPaise(amount), expected);
});

test("rejects invalid, negative, excessive and floating inputs", () => {
  for (const amount of [1, "", "0", "-10", "0.99", "1.001", "1e3", "50000.01", "100,000", "NaN", "01", null]) {
    assert.throws(() => parseAmountPaise(amount), undefined, String(amount));
  }
});

// A small deterministic fake of the connection contract. This tests
// transaction sequencing and error handling, not real InnoDB locking.
function fakePool({ balance = 0, failInsert = false } = {}) {
  const state = {
    wallet: { id: "wallet-A", user: "user-A", balance_paise: balance },
    entries: [],
    calls: [],
    failInsert,
  };

  function connection() {
    let before;
    return {
      async beginTransaction() {
        state.calls.push("begin");
        before = structuredClone({ wallet: state.wallet, entries: state.entries });
      },
      async execute(sql, params) {
        const compact = sql.replace(/\s+/g, " ").trim();
        if (compact.startsWith("INSERT INTO wallets")) {
          assert.equal(params[1], "user-A");
          state.calls.push("ensure");
          return [{ affectedRows: 0 }];
        }
        if (compact.startsWith("SELECT id, balance_paise FROM wallets")) {
          assert.match(compact, /FOR UPDATE/);
          assert.equal(params[0], "user-A");
          state.calls.push("lock");
          return [[{ ...state.wallet }]];
        }
        if (compact.includes("WHERE wallet_id = ? AND idempotency_key = ?")) {
          assert.equal(params[0], state.wallet.id);
          state.calls.push("check-key");
          return [state.entries.filter((entry) => entry.key === params[1])];
        }
        if (compact.startsWith("UPDATE wallets SET balance_paise")) {
          assert.equal(params[1], state.wallet.id);
          state.calls.push("update");
          state.wallet.balance_paise = params[0];
          return [{ affectedRows: 1 }];
        }
        if (compact.startsWith("INSERT INTO wallet_transactions")) {
          state.calls.push("insert");
          if (state.failInsert) throw new Error("injected failure");
          state.entries.push({
            reference: params[0], direction: params[2], source: params[3],
            amount_paise: params[4], balance_after_paise: params[5],
            key: params[6], created_at: new Date("2026-01-01T00:00:00Z"),
          });
          return [{ affectedRows: 1 }];
        }
        if (compact.includes("WHERE reference = ?")) {
          state.calls.push("read-record");
          return [state.entries.filter((entry) => entry.reference === params[0])];
        }
        throw new Error("Unexpected query: " + compact);
      },
      async commit() { state.calls.push("commit"); },
      async rollback() {
        state.calls.push("rollback");
        state.wallet = before.wallet;
        state.entries = before.entries;
      },
      release() { state.calls.push("release"); },
      destroy() { state.calls.push("destroy"); },
    };
  }
  return {
    state,
    async getConnection() { return connection(); },
  };
}

test("first credit updates balance and inserts record before commitment", async () => {
  const pool = fakePool();
  const service = createWalletService(pool);
  const result = await service.creditWallet("user-A", 50000, "key-A");
  assert.equal(result.replayed, false);
  assert.equal(result.transaction.amountPaise, 50000);
  assert.equal(pool.state.wallet.balance_paise, 50000);
  assert.equal(pool.state.entries.length, 1);
  assert.deepEqual(pool.state.calls, [
    "begin", "ensure", "lock", "check-key", "update", "insert", "read-record", "commit", "release",
  ]);
});

test("same key and amount returns the original record without another credit", async () => {
  const pool = fakePool();
  const service = createWalletService(pool);
  const first = await service.creditWallet("user-A", 50000, "key-A");
  const second = await service.creditWallet("user-A", 50000, "key-A");
  assert.equal(second.replayed, true);
  assert.deepEqual(second.transaction, first.transaction);
  assert.equal(pool.state.wallet.balance_paise, 50000);
  assert.equal(pool.state.entries.length, 1);
});

test("same key and different amount rejects with 409", async () => {
  const pool = fakePool();
  const service = createWalletService(pool);
  await service.creditWallet("user-A", 50000, "key-A");
  await assert.rejects(service.creditWallet("user-A", 60000, "key-A"), { statusCode: 409 });
  assert.equal(pool.state.wallet.balance_paise, 50000);
  assert.equal(pool.state.entries.length, 1);
});

test("failed ledger insert rolls back balance and releases connection", async () => {
  const pool = fakePool({ balance: 10000, failInsert: true });
  const service = createWalletService(pool);
  await assert.rejects(service.creditWallet("user-A", 50000, "key-A"), /injected failure/);
  assert.equal(pool.state.wallet.balance_paise, 10000);
  assert.equal(pool.state.entries.length, 0);
  assert.deepEqual(pool.state.calls.slice(-2), ["rollback", "release"]);
});

test("balance cap rejects the operation without a credit", async () => {
  const pool = fakePool({ balance: MAX_BALANCE_PAISE });
  const service = createWalletService(pool);
  await assert.rejects(service.creditWallet("user-A", 100, "key-A"), { statusCode: 409 });
  assert.equal(pool.state.wallet.balance_paise, MAX_BALANCE_PAISE);
  assert.equal(pool.state.entries.length, 0);
});

test("invalid amount is rejected before opening connection", async () => {
  const pool = fakePool();
  const service = createWalletService(pool);
  await assert.rejects(service.creditWallet("user-A", -100, "key-A"), { statusCode: 400 });
  assert.deepEqual(pool.state.calls, []);
});

test("wallet history is scoped by owner, with one extra row for pagination", async () => {
  const data = [{
    reference: "test", direction: "CREDIT", source: "DEMO_TOPUP",
    amount_paise: 100, balance_after_paise: 100, created_at: new Date(),
  }, {
    reference: "test2", direction: "CREDIT", source: "DEMO_TOPUP",
    amount_paise: 100, balance_after_paise: 200, created_at: new Date(),
  }];
  const service = createWalletService({
    async execute(_sql, params) { assert.equal(params[1], "user-A"); return [[]]; },
    async query(sql, params) {
      assert.match(sql, /WHERE w.user_id = \?/);
      assert.deepEqual(params, ["user-A", 2, 1]);
      return [data];
    },
  });
  const result = await service.getTransactions("user-A", { page: 2, limit: 1 });
  assert.equal(result.transactions.length, 1);
  assert.equal(result.pagination.hasNextPage, true);
  assert.equal(result.pagination.hasPreviousPage, true);
});

test("debit uses shared ledger and decreases balance", async () => {
  const pool = fakePool({ balance: 100000 });
  const result = await createWalletService(pool).debitWallet("user-A", 25000, "debit-A");
  assert.equal(result.transaction.direction, "DEBIT");
  assert.equal(result.transaction.source, "DEMO_SPEND");
  assert.equal(result.transaction.balanceAfterPaise, 75000);
  assert.equal(pool.state.wallet.balance_paise, 75000);
});

test("insufficient balance rolls back with 409 and no ledger entry", async () => {
  const pool = fakePool({ balance: 1000 });
  await assert.rejects(createWalletService(pool).debitWallet("user-A", 2000, "debit-A"),
    { statusCode: 409, message: "Insufficient wallet balance" });
  assert.equal(pool.state.wallet.balance_paise, 1000);
  assert.equal(pool.state.entries.length, 0);
  assert.deepEqual(pool.state.calls.slice(-2), ["rollback", "release"]);
});

test("debit replay succeeds even after balance is spent", async () => {
  const pool = fakePool({ balance: 50000 });
  const service = createWalletService(pool);
  const first = await service.debitWallet("user-A", 50000, "debit-A");
  const replay = await service.debitWallet("user-A", 50000, "debit-A");
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.transaction, first.transaction);
  assert.equal(pool.state.wallet.balance_paise, 0);
  assert.equal(pool.state.entries.length, 1);
});

test("credit key cannot be reused for a debit", async () => {
  const pool = fakePool();
  const service = createWalletService(pool);
  await service.creditWallet("user-A", 50000, "same-key");
  await assert.rejects(service.debitWallet("user-A", 50000, "same-key"), { statusCode: 409 });
  assert.equal(pool.state.wallet.balance_paise, 50000);
});

test("failed debit insert rolls back balance", async () => {
  const pool = fakePool({ balance: 100000, failInsert: true });
  await assert.rejects(createWalletService(pool).debitWallet("user-A", 25000, "debit-A"), /injected failure/);
  assert.equal(pool.state.wallet.balance_paise, 100000);
  assert.equal(pool.state.entries.length, 0);
});

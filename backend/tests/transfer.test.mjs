import test from "node:test";
import assert from "node:assert/strict";
import { createTransferService } from "../src/services/transfer.service.js";
import { parseTransfer, parseTransferFilters, parseUuid } from "../src/validations/transfer.validation.js";
import { MAX_BALANCE_PAISE } from "../src/utils/walletMoney.js";

const A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbbbbbbbbbb";
const C = "cccccccccccccccccccccccc";
const CONTACT = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const OTHER_CONTACT = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";
const KEY = "cccccccc-1111-4111-8111-cccccccccccc";
const request = { beneficiaryId: CONTACT, amountPaise: 25050, key: KEY };
const email = "recipient@example.com";

function fakePool({ balanceA = 100000, balanceB = 0, failAt = "", failCommit = false, omitRecipientWallet = false } = {}) {
  const state = {
    wallets: {
      [A]: { id: "wallet-a", currency: "INR", balance_paise: balanceA },
      ...(omitRecipientWallet ? {} : { [B]: { id: "wallet-b", currency: "INR", balance_paise: balanceB } }),
    },
    beneficiaries: [
      { id: CONTACT, owner_user_id: A, recipient_user_id: B, nickname: "Priya", recipient_email: email },
      { id: OTHER_CONTACT, owner_user_id: B, recipient_user_id: A, nickname: "Owner", recipient_email: "owner@example.com" },
    ],
    entries: [], transfers: [], calls: [], failAt, failCommit, active: true,
  };
  const fail = name => { if (state.failAt === name) throw new Error("Injected " + name + " failure"); };
  async function execute(sql, params) {
    const q = sql.replace(/\s+/g, " ").trim();
    if (q.includes("FROM wallet_transfers WHERE sender_user_id = ? AND idempotency_key = ?")) {
      state.calls.push(q.includes("FOR UPDATE") ? "key-locked" : "key-read");
      return [state.transfers.filter(row => row.sender_user_id === params[0] && row.idempotency_key === params[1])];
    }
    if (q.includes("FROM beneficiaries WHERE owner_user_id = ? AND id = ?")) {
      state.calls.push(q.includes("FOR UPDATE") ? "beneficiary-lock" : "beneficiary-read");
      return [state.beneficiaries.filter(row => row.owner_user_id === params[0] && row.id === params[1])];
    }
    if (q.startsWith("INSERT INTO wallets")) {
      state.calls.push("ensure:" + params[1]);
      state.wallets[params[1]] ||= { id: params[0], currency: "INR", balance_paise: 0 };
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("SELECT id, currency, balance_paise FROM wallets")) {
      assert.match(q, /WHERE user_id = \? FOR UPDATE/);
      state.calls.push("lock:" + params[0]);
      return [[state.wallets[params[0]]]];
    }
    if (q.startsWith("SELECT reference FROM wallet_transactions")) {
      assert.match(q, /WHERE wallet_id = \? AND idempotency_key = \? FOR UPDATE/);
      state.calls.push("ledger-key");
      return [state.entries.filter(row => row.wallet_id === params[0] && row.idempotency_key === params[1])];
    }
    if (q.startsWith("UPDATE wallets")) {
      state.calls.push("update:" + params[1]);
      const wallet = Object.values(state.wallets).find(w => w.id === params[1]);
      wallet.balance_paise = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("INSERT INTO wallet_transactions")) {
      state.calls.push("ledger:" + params[2]);
      fail(params[2]);
      const [reference, wallet_id, direction, source, amount_paise, balance_after_paise, idempotency_key] = params;
      state.entries.push({ reference, wallet_id, direction, source, amount_paise, balance_after_paise, idempotency_key });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("INSERT INTO wallet_transfers")) {
      state.calls.push("receipt");
      fail("receipt");
      const [reference, sender_user_id, recipient_user_id, beneficiary_id, recipient_nickname,
        recipient_email, idempotency_key, debit_reference, credit_reference, amount_paise,
        sender_balance_after_paise, recipient_balance_after_paise] = params;
      state.transfers.push({ reference, sender_user_id, recipient_user_id, beneficiary_id, recipient_nickname,
        recipient_email, idempotency_key, debit_reference, credit_reference, amount_paise,
        sender_balance_after_paise, recipient_balance_after_paise, created_epoch: "1797900300.123" });
      return [{ affectedRows: 1 }];
    }
    if (q.includes("FROM wallet_transfers WHERE reference = ?")) {
      if (params.length === 3) {
        assert.match(q, /AND \(sender_user_id = \? OR recipient_user_id = \?\)/);
        return [state.transfers.filter(row => row.reference === params[0] &&
          (row.sender_user_id === params[1] || row.recipient_user_id === params[2]))];
      }
      return [state.transfers.filter(row => row.reference === params[0])];
    }
    throw new Error("Unexpected query: " + q);
  }

  const pool = {
    execute,
    async query(sql, params) {
      assert.match(sql, /ORDER BY created_at DESC, reference DESC LIMIT \? OFFSET \?/);
      const rows = state.transfers.filter(row => sql.includes("OR recipient_user_id")
        ? row.sender_user_id === params[0] || row.recipient_user_id === params[1]
        : sql.includes("WHERE sender_user_id") ? row.sender_user_id === params[0] : row.recipient_user_id === params[0]);
      return [rows.slice(params.at(-1), params.at(-1) + params.at(-2))];
    },
    async getConnection() {
      let before;
      return {
        execute,
        async beginTransaction() {
          state.calls.push("begin");
          before = structuredClone({ wallets: state.wallets, entries: state.entries, transfers: state.transfers });
        },
        async commit() {
          // Mimic a lost response after DB commit: rollback cannot undo committed work.
          state.calls.push("commit"); before = null;
          if (state.failCommit) { state.failCommit = false; throw new Error("Connection lost after commit"); }
        },
        async rollback() {
          state.calls.push("rollback");
          if (before) Object.assign(state, before);
        },
        release() { state.calls.push("release"); },
        destroy() { state.calls.push("destroy"); },
      };
    },
  };
  const service = createTransferService(pool, async (id, savedEmail) => {
    state.calls.push("active-recipient:" + id);
    assert.ok(savedEmail.includes("@"));
    return state.active;
  });
  return { pool, service, state };
}

test("parses exact rupee amount and normalized UUIDs", () => {
  assert.deepEqual(parseTransfer({ beneficiaryId: CONTACT.toUpperCase(), amount: "250.50" }, KEY.toUpperCase()), request);
  assert.equal(parseUuid(CONTACT), CONTACT);
});

test("rejects invalid amounts, keys, UUID and extra client recipient fields", () => {
  for (const body of [{ beneficiaryId: CONTACT, amount: 10 }, { beneficiaryId: CONTACT, amount: "0.99" },
    { beneficiaryId: CONTACT, amount: "50000.01" }, { beneficiaryId: CONTACT, amount: "1.001" },
    { beneficiaryId: CONTACT, amount: "-1" }, { beneficiaryId: CONTACT, amount: "1e3" },
    { beneficiaryId: "invalid", amount: "10" }, { beneficiaryId: CONTACT, amount: "10", recipientUserId: B }]) {
    assert.throws(() => parseTransfer(body, KEY), { statusCode: 400 });
  }
  assert.throws(() => parseTransfer({ beneficiaryId: CONTACT, amount: "1" }, undefined), { statusCode: 400 });
});

test("validates list direction and pagination", () => {
  assert.deepEqual(parseTransferFilters({}), { direction: "", page: 1, limit: 10 });
  assert.deepEqual(parseTransferFilters({ direction: "RECEIVED", page: "2", limit: "50" }), { direction: "RECEIVED", page: 2, limit: 50 });
  for (const query of [{ direction: "DEBIT" }, { limit: "51" }, { page: "0" }, { userId: A }]) {
    assert.throws(() => parseTransferFilters(query), { statusCode: 400 });
  }
});

test("two balance updates, matching debit/credit and receipt commit together", async () => {
  const { service, state } = fakePool();
  const result = await service.create(A, request);
  assert.equal(result.replayed, false);
  assert.equal(result.transfer.direction, "SENT");
  assert.equal(result.transfer.balanceAfterPaise, 74950);
  assert.equal(state.wallets[A].balance_paise, 74950);
  assert.equal(state.wallets[B].balance_paise, 25050);
  assert.equal(state.wallets[A].balance_paise + state.wallets[B].balance_paise, 100000);
  assert.equal(state.entries.length, 2);
  assert.equal(state.transfers.length, 1);
  assert.equal(state.entries[0].direction, "DEBIT");
  assert.equal(state.entries[1].direction, "CREDIT");
  assert.equal(state.entries[0].amount_paise, state.entries[1].amount_paise);
  assert.equal(state.entries[0].idempotency_key, KEY);
  assert.notEqual(state.entries[1].idempotency_key, KEY);
  assert.equal(state.transfers[0].debit_reference, state.entries[0].reference);
  assert.equal(state.transfers[0].credit_reference, state.entries[1].reference);
  assert.deepEqual(state.calls.slice(-5), ["ledger:DEBIT", "ledger:CREDIT", "receipt", "commit", "release"]);
});

test("recipient wallet initializes lazily inside the transaction", async () => {
  const { service, state } = fakePool({ omitRecipientWallet: true });
  await service.create(A, request);
  assert.equal(state.wallets[B].balance_paise, 25050);
});

test("wallet initialization and locks use sorted IDs even for reverse direction", async () => {
  const { service, state } = fakePool({ balanceB: 100000 });
  await service.create(B, { ...request, beneficiaryId: OTHER_CONTACT });
  assert.deepEqual(state.calls.filter(call => call.startsWith("ensure:") || call.startsWith("lock:")),
    ["ensure:" + A, "lock:" + A, "ensure:" + B, "lock:" + B]);
});

test("replay after beneficiary removal and recipient blocking changes nothing", async () => {
  const { service, state } = fakePool();
  const result = await service.create(A, request);
  state.beneficiaries = []; state.active = false;
  const replay = await service.create(A, request);
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.transfer, result.transfer);
  assert.equal(state.transfers.length, 1);
  assert.equal(state.entries.length, 2);
});

test("replay works when commit succeeded but response was lost", async () => {
  const { service, state } = fakePool({ failCommit: true });
  await assert.rejects(service.create(A, request), /Connection lost/);
  assert.equal(state.entries.length, 2);
  const result = await service.create(A, request);
  assert.equal(result.replayed, true);
  assert.equal(state.wallets[A].balance_paise, 74950);
});

test("same key with changed amount or contact is rejected", async () => {
  const { service, state } = fakePool();
  await service.create(A, request);
  await assert.rejects(service.create(A, { ...request, amountPaise: 100 }), { statusCode: 409 });
  await assert.rejects(service.create(A, { ...request, beneficiaryId: OTHER_CONTACT }), { statusCode: 409 });
  assert.equal(state.entries.length, 2);
});

test("sender key cannot be reused from a previous credit or debit", async () => {
  const { service, state } = fakePool();
  state.entries.push({ wallet_id: "wallet-a", idempotency_key: KEY, source: "DEMO_TOPUP" });
  await assert.rejects(service.create(A, request), { statusCode: 409 });
  assert.equal(state.entries.length, 1);
  assert.equal(state.wallets[A].balance_paise, 100000);
});

test("insufficient funds roll back without ledger writes", async () => {
  const { service, state } = fakePool({ balanceA: 25000 });
  await assert.rejects(service.create(A, request), { statusCode: 409 });
  assert.equal(state.wallets[A].balance_paise, 25000);
  assert.equal(state.wallets[B].balance_paise, 0);
  assert.equal(state.entries.length, 0);
});

test("recipient wallet cap rejects credit and leaves sender unchanged", async () => {
  const { service, state } = fakePool({ balanceB: MAX_BALANCE_PAISE });
  await assert.rejects(service.create(A, request), { statusCode: 409 });
  assert.equal(state.wallets[A].balance_paise, 100000);
  assert.equal(state.wallets[B].balance_paise, MAX_BALANCE_PAISE);
  assert.equal(state.entries.length, 0);
});

test("foreign beneficiary cannot be used", async () => {
  const { service, state } = fakePool();
  await assert.rejects(service.create(C, request), { statusCode: 404 });
  assert.ok(!state.calls.includes("begin"));
  assert.equal(state.entries.length, 0);
});

test("self recipient fails before wallet mutation", async () => {
  const { service, state } = fakePool();
  state.beneficiaries[0].recipient_user_id = A;
  await assert.rejects(service.create(A, request), { statusCode: 400 });
  assert.ok(!state.calls.includes("begin"));
});

test("blocked or changed recipient is rejected before money moves", async () => {
  const { service, state } = fakePool();
  state.active = false;
  await assert.rejects(service.create(A, request), { statusCode: 409 });
  assert.equal(state.wallets[A].balance_paise, 100000);
  assert.equal(state.entries.length, 0);
});

for (const failAt of ["DEBIT", "CREDIT", "receipt"]) {
  test(`failure writing ${failAt} rolls back both balances and all records`, async () => {
    const { service, state } = fakePool({ failAt });
    await assert.rejects(service.create(A, request), /Injected/);
    assert.equal(state.wallets[A].balance_paise, 100000);
    assert.equal(state.wallets[B].balance_paise, 0);
    assert.equal(state.entries.length, 0);
    assert.equal(state.transfers.length, 0);
    assert.deepEqual(state.calls.slice(-2), ["rollback", "release"]);
  });
}

test("receipt visible to sender and recipient only, with their own balance/ledger reference", async () => {
  const { service, state } = fakePool();
  const result = await service.create(A, request);
  const sender = await service.getByReference(A, result.transfer.reference);
  const recipient = await service.getByReference(B, result.transfer.reference);
  assert.equal(sender.direction, "SENT");
  assert.equal(sender.balanceAfterPaise, 74950);
  assert.equal(recipient.direction, "RECEIVED");
  assert.equal(recipient.balanceAfterPaise, 25050);
  assert.equal(recipient.ledgerReference, state.entries[1].reference);
  assert.ok(!("recipientEmail" in recipient));
  for (const name of ["sender_user_id", "recipient_user_id", "idempotency_key", "recipient_balance_after_paise"]) assert.ok(!(name in sender));
  await assert.rejects(service.getByReference(C, result.transfer.reference), { statusCode: 404 });
  assert.equal((await service.getByKey(A, KEY)).reference, result.transfer.reference);
  await assert.rejects(service.getByKey(B, KEY), { statusCode: 404 });
});

test("history lists only owner's sent/received transfers", async () => {
  const { service } = fakePool();
  await service.create(A, request);
  assert.equal((await service.list(A, { direction: "SENT", page: 1, limit: 10 })).transfers.length, 1);
  assert.equal((await service.list(A, { direction: "RECEIVED", page: 1, limit: 10 })).transfers.length, 0);
  assert.equal((await service.list(B, { direction: "", page: 1, limit: 10 })).transfers[0].direction, "RECEIVED");
  assert.equal((await service.list(C, { direction: "", page: 1, limit: 10 })).transfers.length, 0);
});

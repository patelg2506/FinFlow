import test from "node:test";
import assert from "node:assert/strict";
import { createTransferService } from "../src/services/transfer.service.js";
import { persistTransferNotifications } from "../src/services/notification.service.js";
import { RiskBlockedError } from "../src/security/riskCore.js";

const A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbbbbbbbbbb";
const C = "cccccccccccccccccccccccc";
const CONTACT = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const OTHER_CONTACT = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";
const KEY = "cccccccc-1111-4111-8111-cccccccccccc";
const request = { beneficiaryId: CONTACT, amountPaise: 25050, key: KEY };
const email = "recipient@example.com";

function fakePool({ balanceA = 100000, balanceB = 0, failAt = "", failCommit = false, omitRecipientWallet = false, failPublish = false, checkRisk = null } = {}) {
  const state = {
    wallets: {
      [A]: { id: "wallet-a", currency: "INR", balance_paise: balanceA },
      ...(omitRecipientWallet ? {} : { [B]: { id: "wallet-b", currency: "INR", balance_paise: balanceB } }),
    },
    beneficiaries: [
      { id: CONTACT, owner_user_id: A, recipient_user_id: B, nickname: "Priya", recipient_email: email },
      { id: OTHER_CONTACT, owner_user_id: B, recipient_user_id: A, nickname: "Owner", recipient_email: "owner@example.com" },
    ],
    entries: [], transfers: [], notices: [], signals: [], calls: [], failAt, failCommit, active: true,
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
    if (q.startsWith("INSERT INTO notifications")) {
      state.calls.push("notices");
      fail("notices"); 
      state.notices.push({ id: params[0], owner: params[1], ref: params[2], amount: params[3], type: "TRANSFER_SENT" },
        { id: params[4], owner: params[5], ref: params[6], amount: params[7], type: "TRANSFER_RECEIVED" });
      return [{ affectedRows: 2 }];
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
          before = structuredClone({ wallets: state.wallets, entries: state.entries, transfers: state.transfers, notices: state.notices });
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
  }, { persist: persistTransferNotifications, publish(userId, reason) {
    assert.ok(state.calls.includes("commit"));
    state.calls.push("publish");
    if (failPublish) throw new Error("Signal lost");
    state.signals.push({ userId, reason });
  } }, { checkRisk });
  return { pool, service, state };
}

test("transfer blocked under sender lock before any ledger or notification writes",async()=>{
 const {service,state}=fakePool({checkRisk:async(_db,input)=>{
  assert.equal(input.walletId,"wallet-a");assert.equal(input.operation,"TRANSFER");
  throw new RiskBlockedError({decision:"BLOCKED"});
 }});
 await assert.rejects(service.create(A,request),{statusCode:429});
 assert.equal(state.wallets[A].balance_paise,100000);assert.equal(state.wallets[B].balance_paise,0);
 assert.equal(state.entries.length,0);assert.equal(state.transfers.length,0);assert.equal(state.notices.length,0);assert.equal(state.signals.length,0);
});
test("committed transfer replay does not repeat risk evaluation or alerts",async()=>{
 let checks=0;const {service,state}=fakePool({checkRisk:async()=>{checks++;return {decision:"FLAGGED"};}});
 const first=await service.create(A,request);assert.equal(first.risk.decision,"FLAGGED");
 const again=await service.create(A,request);assert.equal(again.replayed,true);assert.equal(again.risk,undefined);assert.equal(checks,1);assert.equal(state.notices.length,2);
});

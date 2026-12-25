import test from "node:test";
import assert from "node:assert/strict";
import { createWalletService } from "../src/services/wallet.service.js";
import { RiskBlockedError } from "../src/security/riskCore.js";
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

test("guard runs after lock/key check, rejects before balance and ledger writes",async()=>{
 const pool=fakePool({balance:10000});
 const service=createWalletService(pool,{checkRisk:async(_db,input)=>{
  assert.deepEqual(pool.state.calls,["begin","ensure","lock","check-key"]);
  assert.equal(input.operation,"DEBIT");
  throw new RiskBlockedError({decision:"BLOCKED"});
 }});
 await assert.rejects(service.debitWallet("user-A",100,"key"),{statusCode:429});
 assert.equal(pool.state.wallet.balance_paise,10000);assert.equal(pool.state.entries.length,0);
 assert.deepEqual(pool.state.calls.slice(-2),["rollback","release"]);
});
test("replay bypasses risk evaluation; result includes risk only on new commit",async()=>{
 const pool=fakePool();let checks=0;
 const service=createWalletService(pool,{checkRisk:async()=>{checks++;return {decision:"FLAGGED"};}});
 const first=await service.creditWallet("user-A",50000,"key");assert.equal(first.risk.decision,"FLAGGED");
 const replay=await service.creditWallet("user-A",50000,"key");assert.equal(replay.replayed,true);assert.equal(replay.risk,undefined);assert.equal(checks,1);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCreateBeneficiary, parseUpdateBeneficiary, parseBeneficiaryId, parseBeneficiaryFilters,
} from "../src/validations/beneficiary.validation.js";
import { createBeneficiaryService } from "../src/services/beneficiary.service.js";

const A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbbbbbbbbbb";
const C = "cccccccccccccccccccccccc";
const ID = "d1ee371e-5af0-4c54-8d5c-7b982c20b9d8";

function fakePool() {
  const state = { entries: [], calls: [] };
  const pool = {
    async execute(sql, params) {
      const statement = sql.replace(/\s+/g, " ").trim();
      state.calls.push([statement, params]);
      if (statement.startsWith("INSERT INTO beneficiaries")) {
        const [id, owner, recipient, nickname, email] = params;
        if (state.entries.some(row => row.owner_user_id === owner &&
            (row.recipient_user_id === recipient || row.recipient_email === email))) {
          throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
        }
        state.entries.push({ id, owner_user_id: owner, recipient_user_id: recipient,
          nickname, recipient_email: email, created_epoch: "1797900300.123", updated_epoch: "1797900300.123" });
        return [{ affectedRows: 1 }];
      }
      if (statement.startsWith("SELECT")) {
        assert.match(statement, /WHERE owner_user_id = \? AND id = \?/);
        return [state.entries.filter(row => row.owner_user_id === params[0] && row.id === params[1])];
      }
      if (statement.startsWith("UPDATE")) {
        assert.match(statement, /UPDATE beneficiaries SET nickname = \? WHERE owner_user_id = \? AND id = \?/);
        const row = state.entries.find(row => row.owner_user_id === params[1] && row.id === params[2]);
        if (row) row.nickname = params[0];
        return [{ affectedRows: row ? 1 : 0 }];
      }
      if (statement.startsWith("DELETE")) {
        assert.match(statement, /DELETE FROM beneficiaries WHERE owner_user_id = \? AND id = \?/);
        const length = state.entries.length;
        state.entries = state.entries.filter(row => row.owner_user_id !== params[0] || row.id !== params[1]);
        return [{ affectedRows: length - state.entries.length }];
      }
      throw new Error("Unexpected SQL " + statement);
    },
    async query(sql, params) {
      assert.match(sql, /WHERE owner_user_id = \?/);
      assert.match(sql, /ORDER BY created_at DESC, id DESC LIMIT \? OFFSET \?/);
      state.calls.push([sql, params]);
      let rows = state.entries.filter(row => row.owner_user_id === params[0]);
      if (params.length === 5) {
        assert.match(sql, /LOCATE\(\?, LOWER\(nickname\)\)/);
        rows = rows.filter(row => row.nickname.toLowerCase().includes(params[1]) ||
          row.recipient_email.toLowerCase().includes(params[2]));
      }
      return [rows.slice(params.at(-1), params.at(-1) + params.at(-2))];
    },
  };
  return { pool, state };
}

const users = {
  "a@example.com": { id: A },
  "b@example.com": { id: B },
  "c@example.com": { id: C },
};
const find = async email => users[email] || null;
const inputB = { nickname: "Priya", email: "b@example.com" };
const inputC = { nickname: "Karan", email: "c@example.com" };

test("creation payload normalizes email and nickname", () => {
  assert.deepEqual(parseCreateBeneficiary({ nickname: "  Priya  ", email: " B@Example.com " }), inputB);
});

test("rejects missing/invalid and unexpected creation fields", () => {
  for (const payload of [null, [], {}, { ...inputB, ownerUserId: A }, { ...inputB, recipientUserId: C },
    { ...inputB, email: {} }, { ...inputB, email: "not-an-email" }, { ...inputB, nickname: "a" },
    { ...inputB, nickname: "a\nb" }, { ...inputB, nickname: "a".repeat(61) }]) {
    assert.throws(() => parseCreateBeneficiary(payload), { statusCode: 400 });
  }
});

test("update accepts only nickname, not email or recipient ID", () => {
  assert.deepEqual(parseUpdateBeneficiary({ nickname: "  New label " }), { nickname: "New label" });
  for (const payload of [{}, { nickname: "New", email: "c@example.com" },
    { nickname: "New", recipientUserId: C }, { nickname: "New", ownerUserId: B }]) {
    assert.throws(() => parseUpdateBeneficiary(payload), { statusCode: 400 });
  }
});

test("validates UUID and normalizes uppercase", () => {
  assert.equal(parseBeneficiaryId(ID.toUpperCase()), ID);
  assert.throws(() => parseBeneficiaryId("abc"), { statusCode: 400 });
});

test("list validation applies defaults and literal search", () => {
  assert.deepEqual(parseBeneficiaryFilters({}), { search: "", page: 1, limit: 12 });
  assert.deepEqual(parseBeneficiaryFilters({ search: " A_% ", page: "2", limit: "20" }), { search: "a_%", page: 2, limit: 20 });
  for (const query of [{ page: "0" }, { limit: "51" }, { page: "1e3" }, { search: [] },
    { search: "x".repeat(101) }, { ownerUserId: A }]) {
    assert.throws(() => parseBeneficiaryFilters(query), { statusCode: 400 });
  }
});

test("create saves immutable recipient ID and returns a restricted DTO", async () => {
  const { pool, state } = fakePool();
  const service = createBeneficiaryService(pool, find);
  const data = await service.create(A, inputB);
  assert.equal(state.entries[0].owner_user_id, A);
  assert.equal(state.entries[0].recipient_user_id, B);
  assert.equal(data.nickname, "Priya");
  assert.equal(data.email, "b@example.com");
  assert.match(data.id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(Object.keys(data).sort(), ["createdAt", "email", "id", "nickname", "updatedAt"]);
});

test("unavailable recipient rejected before SQL insert", async () => {
  const { pool, state } = fakePool();
  await assert.rejects(createBeneficiaryService(pool, find).create(A, { ...inputB, email: "blocked@example.com" }),
    { statusCode: 404 });
  assert.equal(state.calls.length, 0);
});

test("self-recipient rejected before SQL insert", async () => {
  const { pool, state } = fakePool();
  await assert.rejects(createBeneficiaryService(pool, find).create(A, { ...inputB, email: "a@example.com" }),
    { statusCode: 400 });
  assert.equal(state.calls.length, 0);
});

test("same owner cannot save the same recipient twice; another owner can", async () => {
  const { pool, state } = fakePool();
  const service = createBeneficiaryService(pool, find);
  await service.create(A, inputB);
  await assert.rejects(service.create(A, inputB), { statusCode: 409 });
  await service.create(C, inputB);
  assert.equal(state.entries.length, 2);
});

test("list returns only owner records and paginates with one extra row", async () => {
  const { pool } = fakePool();
  const service = createBeneficiaryService(pool, find);
  await service.create(A, inputB); await service.create(A, inputC); await service.create(B, inputC);
  const result = await service.list(A, { search: "", page: 1, limit: 1 });
  assert.equal(result.beneficiaries.length, 1);
  assert.equal(result.pagination.hasNextPage, true);
  const next = await service.list(A, { search: "", page: 2, limit: 1 });
  assert.equal(next.beneficiaries.length, 1);
  assert.equal(next.pagination.hasNextPage, false);
});

test("list search is literal, parameterized and owner-scoped", async () => {
  const { pool, state } = fakePool();
  const service = createBeneficiaryService(pool, find);
  await service.create(A, inputB);
  await service.create(A, inputC);
  await service.create(B, inputC);
  const result = await service.list(A, { search: "kar", page: 1, limit: 12 });
  assert.deepEqual(result.beneficiaries.map(row => row.nickname), ["Karan"]);
  await service.list(A, { search: "%_'", page: 1, limit: 12 });
  assert.deepEqual(state.calls.at(-1)[1], [A, "%_'", "%_'", 13, 0]);
});

test("foreign and missing records return the same 404 from GET", async () => {
  const { pool } = fakePool();
  const service = createBeneficiaryService(pool, find);
  const data = await service.create(A, inputB);
  assert.equal((await service.getById(A, data.id)).nickname, "Priya");
  await assert.rejects(service.getById(C, data.id), { statusCode: 404 });
  await assert.rejects(service.getById(A, ID), { statusCode: 404 });
});

test("owner edits nickname; recipient and email stay unchanged", async () => {
  const { pool, state } = fakePool();
  const service = createBeneficiaryService(pool, find);
  const data = await service.create(A, inputB);
  const same = await service.update(A, data.id, { nickname: "Priya" });
  assert.equal(same.nickname, "Priya");
  const changed = await service.update(A, data.id, { nickname: "Family" });
  assert.equal(changed.nickname, "Family");
  assert.equal(state.entries[0].recipient_user_id, B);
  assert.equal(state.entries[0].recipient_email, inputB.email);
});

test("foreign update and delete cannot change another owner's beneficiary", async () => {
  const { pool, state } = fakePool();
  const service = createBeneficiaryService(pool, find);
  const data = await service.create(A, inputB);
  await assert.rejects(service.update(C, data.id, { nickname: "Unauthorized" }), { statusCode: 404 });
  await assert.rejects(service.remove(C, data.id), { statusCode: 404 });
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].nickname, "Priya");
});

test("owner can delete and re-add a contact without affecting other users", async () => {
  const { pool, state } = fakePool();
  const service = createBeneficiaryService(pool, find);
  const data = await service.create(A, inputB);
  await service.create(C, inputB);
  await service.remove(A, data.id);
  assert.equal(state.entries.length, 1);
  await assert.rejects(service.getById(A, data.id), { statusCode: 404 });
  await assert.rejects(service.remove(A, data.id), { statusCode: 404 });
  const other = await service.create(A, inputB);
  assert.notEqual(other.id, data.id);
  assert.equal(state.entries.length, 2);
});

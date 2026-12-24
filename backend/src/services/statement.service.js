import { safeDbInteger } from "../utils/walletMoney.js";

export const MAX_STATEMENT_ROWS = 5000;
function ledgerError() {
  return Object.assign(new Error("Statement could not be reconciled with the wallet ledger. Contact support."), { statusCode: 409 });
}
function exactAdd(a, b) {
  const result = a + b;
  if (!Number.isSafeInteger(result)) throw ledgerError();
  return result;
}

export function buildStatement({ wallet, openingBalancePaise, rows, filters, generatedAt = new Date().toISOString() }) {
  if (rows.length > MAX_STATEMENT_ROWS) {
    throw Object.assign(new Error("Statement exceeds 5,000 transactions. Choose a shorter date range."), { statusCode: 400 });
  }
  const opening = safeDbInteger(openingBalancePaise);
  let credit = 0, debit = 0, balance = opening;
  const items = rows.map(row => {
    const amount = safeDbInteger(row.amount_paise);
    const recordedBalance = safeDbInteger(row.balance_after_paise);
    if (amount <= 0 || typeof row.reference !== "string" || typeof row.source !== "string" ||
        !/^[a-f0-9-]{36}$/i.test(row.reference) || !/^[A-Z0-9_]{1,32}$/.test(row.source)) throw ledgerError();
    if (row.direction === "CREDIT") {
      credit = exactAdd(credit, amount);
      balance = exactAdd(balance, amount);
    } else if (row.direction === "DEBIT") {
      debit = exactAdd(debit, amount);
      balance = exactAdd(balance, -amount);
    } else throw ledgerError();
    // Do not silently issue incorrect statements if historical balances do not reconcile.
    if (balance !== recordedBalance || balance < 0) throw ledgerError();
    const epoch = Number(row.created_epoch);
    if (!Number.isFinite(epoch) || epoch < filters.fromEpoch || epoch >= filters.untilEpoch) throw ledgerError();
    return { reference: row.reference, direction: row.direction, source: row.source,
      amountPaise: amount, balanceAfterPaise: recordedBalance,
      createdAt: new Date(Math.round(epoch * 1000)).toISOString() };
  });
  const { from, to, days, timezone } = filters;
  return {
    range: { from, to, days, timezone },
    walletLabel: wallet ? "Wallet ending " + wallet.id.slice(-8).toUpperCase() : "No wallet created",
    currency: wallet?.currency ?? "INR",
    generatedAt,
    summary: {
      openingBalancePaise: opening, creditPaise: credit, debitPaise: debit,
      closingBalancePaise: balance, transactionCount: items.length,
    },
    items,
  };
}

export function paginateStatement(statement, { page, limit }) {
  const total = statement.items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { ...statement, items: statement.items.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total, totalPages, hasPreviousPage: page > 1, hasNextPage: page < totalPages } };
}

export function createStatementService(pool) {
  async function read(userId, filters) {
    const connection = await pool.getConnection();
    let started = false, discard = false;
    try {
      await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
      started = true;
      const [wallets] = await connection.execute(
        "SELECT id, currency FROM wallets WHERE user_id = ? LIMIT 1", [userId]);
      const wallet = wallets[0];
      let openingBalancePaise = 0, rows = [];
      if (wallet) {
        const [prior] = await connection.execute(
          `SELECT balance_after_paise FROM wallet_transactions
           WHERE wallet_id = ? AND created_at < FROM_UNIXTIME(?)
           ORDER BY created_at DESC, id DESC LIMIT 1`, [wallet.id, filters.fromEpoch]);
        openingBalancePaise = prior[0]?.balance_after_paise ?? 0;
        [rows] = await connection.query(
          `SELECT reference, direction, source, amount_paise, balance_after_paise,
             UNIX_TIMESTAMP(created_at) AS created_epoch
           FROM wallet_transactions
           WHERE wallet_id = ? AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)
           ORDER BY created_at ASC, id ASC LIMIT ?`,
          [wallet.id, filters.fromEpoch, filters.untilEpoch, MAX_STATEMENT_ROWS + 1]);
      }
      const statement = buildStatement({ wallet, openingBalancePaise, rows, filters });
      await connection.commit();
      return statement;
    } catch (error) {
      if (started) {
        try { await connection.rollback(); } catch { discard = true; connection.destroy(); }
      } else { discard = true; connection.destroy(); }
      throw error;
    } finally { if (!discard) connection.release(); }
  }
  async function preview(userId, filters) {
    return paginateStatement(await read(userId, filters), filters);
  }
  return { read, preview };
}

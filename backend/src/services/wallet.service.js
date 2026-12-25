import { randomUUID } from "node:crypto";
import {
  MAX_BALANCE_PAISE,
  MIN_TOP_UP_PAISE,
  MAX_TOP_UP_PAISE,
  safeDbInteger,
} from "../utils/walletMoney.js";

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function transactionDto(row) {
  return {
    reference: row.reference,
    direction: row.direction,
    source: row.source,
    amountPaise: safeDbInteger(row.amount_paise),
    balanceAfterPaise: safeDbInteger(row.balance_after_paise),
    createdAt: row.created_at,
  };
}

const TX_FIELDS = "reference, direction, source, amount_paise, balance_after_paise, created_at";

// Dependency injection lets the same business logic be tested with a fake pool.
export function createWalletService(pool, { checkRisk = null } = {}) {
  async function ensureWallet(db, userId) {
    await db.execute(
      "INSERT INTO wallets (id, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = id",
      [randomUUID(), userId]
    );
  }

  async function getWallet(userId) {
    await ensureWallet(pool, userId);

    const [rows] = await pool.execute(
      `SELECT w.id, w.currency, w.balance_paise, w.created_at,
        COALESCE(SUM(CASE WHEN t.direction = 'CREDIT' THEN t.amount_paise ELSE 0 END), 0) AS total_credited_paise,
        COALESCE(SUM(CASE WHEN t.direction = 'DEBIT' THEN t.amount_paise ELSE 0 END), 0) AS total_debited_paise,
        COUNT(t.id) AS transaction_count
        FROM wallets w
        LEFT JOIN wallet_transactions t ON t.wallet_id = w.id
        WHERE w.user_id = ?
        GROUP BY w.id, w.currency, w.balance_paise, w.created_at`,
      [userId]
    );

    if (!rows[0]) throw new Error("Wallet initialization failed");
    const row = rows[0];
    return {
      id: row.id,
      currency: row.currency,
      balancePaise: safeDbInteger(row.balance_paise),
      totalCreditedPaise: safeDbInteger(row.total_credited_paise),
      totalDebitedPaise: safeDbInteger(row.total_debited_paise),
      transactionCount: safeDbInteger(row.transaction_count),
      createdAt: row.created_at,
    };
  }

  async function mutateWallet(userId, amountPaise, key, direction, source) {
    if (!Number.isSafeInteger(amountPaise) ||
        amountPaise < MIN_TOP_UP_PAISE ||
        amountPaise > MAX_TOP_UP_PAISE) {
      throw httpError(400, "Invalid transaction amount");
    }
    const connection = await pool.getConnection();
    let discard = false;

    try {
      await connection.beginTransaction();
      await ensureWallet(connection, userId);

      // This is a locking read on the wallet's unique owner row.
      const [walletRows] = await connection.execute(
        "SELECT id, balance_paise FROM wallets WHERE user_id = ? FOR UPDATE",
        [userId]
      );
      if (!walletRows[0]) throw new Error("Wallet initialization failed");
      const wallet = walletRows[0];

      // Check the idempotency record only after locking the wallet.
      const [existing] = await connection.execute(
        `SELECT ${TX_FIELDS} FROM wallet_transactions
          WHERE wallet_id = ? AND idempotency_key = ? FOR UPDATE`,
        [wallet.id, key]
      );

      if (existing.length) {
        if (safeDbInteger(existing[0].amount_paise) !== amountPaise ||
            existing[0].direction !== direction ||
            existing[0].source !== source) {
          throw httpError(409, "Idempotency key already used for a different request");
        }

        const transaction = transactionDto(existing[0]);
        await connection.commit();
        return { replayed: true, transaction };
      }

      const balance = safeDbInteger(wallet.balance_paise);
      const newBalance = balance + (direction === "CREDIT" ? amountPaise : -amountPaise);
      if (newBalance < 0) {
        throw httpError(409, "Insufficient wallet balance");
      }
      if (newBalance > MAX_BALANCE_PAISE) {
        throw httpError(409, "Demo wallet balance cannot exceed ₹10,00,000");
      }

      // Execute only for a new viable mutation; the wallet row remains locked.
      const risk = checkRisk ? await checkRisk(connection, {
        walletId: wallet.id, operation: direction === "CREDIT" ? "TOPUP" : "DEBIT", amountPaise,
      }) : null;

      await connection.execute(
        "UPDATE wallets SET balance_paise = ? WHERE id = ?",
        [newBalance, wallet.id]
      );

      const reference = randomUUID();

      await connection.execute(
        `INSERT INTO wallet_transactions
          (reference, wallet_id, direction, source, amount_paise, balance_after_paise, idempotency_key)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [reference, wallet.id, direction, source, amountPaise, newBalance, key]
      );

      const [created] = await connection.execute(
        `SELECT ${TX_FIELDS} FROM wallet_transactions WHERE reference = ?`,
        [reference]
      );

      const transaction = transactionDto(created[0]);
      await connection.commit();
      return { replayed: false, transaction, ...(risk ? { risk } : {}) };

    } catch (error) {
      try {
        await connection.rollback();
      } catch {
        discard = true;
        connection.destroy();
      }
      if (["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error.code)) {
        throw httpError(503, "Wallet busy. Retry with the same Idempotency-Key.");
      }
      throw error;
    } finally {
      if (!discard) connection.release();
    }
  }

  // Credit and debit use the same locked wallet row and idempotency logic.
  const creditWallet = (userId, amountPaise, key) =>
    mutateWallet(userId, amountPaise, key, "CREDIT", "DEMO_TOPUP");

  const debitWallet = (userId, amountPaise, key) =>
    mutateWallet(userId, amountPaise, key, "DEBIT", "DEMO_SPEND");

  async function getTransactions(userId, { page, limit }) {
    await ensureWallet(pool, userId);

    // Read one extra row rather than running a separate COUNT query.
    const [rows] = await pool.query(
      `SELECT t.reference, t.direction, t.source, t.amount_paise,
        t.balance_after_paise, t.created_at
        FROM wallet_transactions t
        INNER JOIN wallets w ON w.id = t.wallet_id
        WHERE w.user_id = ?
        ORDER BY t.id DESC LIMIT ? OFFSET ?`,
      [userId, limit + 1, (page - 1) * limit]
    );

    return {
      transactions: rows.slice(0, limit).map(transactionDto),
      pagination: {
        page,
        limit,
        hasPreviousPage: page > 1,
        hasNextPage: rows.length > limit,
      },
    };
  }

  return { getWallet, creditWallet, debitWallet, getTransactions };
}

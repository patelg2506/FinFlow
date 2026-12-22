import { safeDbInteger } from "../utils/walletMoney.js";

export const MAX_EXPORT_ROWS = 5000;

const SELECT = `SELECT t.reference, t.direction, t.source, w.currency,
  t.amount_paise, t.balance_after_paise, UNIX_TIMESTAMP(t.created_at) AS created_epoch
  FROM wallet_transactions t INNER JOIN wallets w ON w.id = t.wallet_id`;

function dto(row) {
  return {
    reference: row.reference,
    direction: row.direction,
    source: row.source,
    currency: row.currency,
    // The ledger contains only successfully committed transactions.
    status: "SUCCESS",
    amountPaise: safeDbInteger(row.amount_paise),
    balanceAfterPaise: safeDbInteger(row.balance_after_paise),
    createdAt: new Date(Math.round(Number(row.created_epoch) * 1000)).toISOString(),
  };
}

function buildQuery(userId, filters) {
  // Owner is always taken from the authenticated request, never query parameters.
  const conditions = ["w.user_id = ?"];
  const values = [userId];

  if (filters.direction) {
    conditions.push("t.direction = ?");
    values.push(filters.direction);
  }
  if (filters.reference) {
    conditions.push("t.reference LIKE ?");
    values.push(filters.reference + "%");
  }
  if (filters.fromEpoch !== undefined) {
    conditions.push("t.created_at >= FROM_UNIXTIME(?)");
    values.push(filters.fromEpoch);
  }
  if (filters.untilEpoch !== undefined) {
    conditions.push("t.created_at < FROM_UNIXTIME(?)");
    values.push(filters.untilEpoch);
  }

  return { sql: SELECT + " WHERE " + conditions.join(" AND "), values };
}

export function createTransactionService(pool) {
  async function list(userId, filters) {
    const { sql, values } = buildQuery(userId, filters);
    const { page, limit } = filters;
    const [rows] = await pool.query(sql + " ORDER BY t.id DESC LIMIT ? OFFSET ?",
      [...values, limit + 1, (page - 1) * limit]);
    return {
      transactions: rows.slice(0, limit).map(dto),
      pagination: { page, limit, hasPreviousPage: page > 1, hasNextPage: rows.length > limit },
    };
  }

  async function getByReference(userId, reference) {
    const [rows] = await pool.execute(SELECT + " WHERE w.user_id = ? AND t.reference = ? LIMIT 1",
      [userId, reference]);
    // Same response for unknown and foreign references.
    if (!rows.length) throw Object.assign(new Error("Transaction not found"), { statusCode: 404 });
    return dto(rows[0]);
  }

  async function exportRows(userId, filters) {
    const { sql, values } = buildQuery(userId, filters);
    const [rows] = await pool.query(sql + " ORDER BY t.id DESC LIMIT ?", [...values, MAX_EXPORT_ROWS + 1]);
    if (rows.length > MAX_EXPORT_ROWS) {
      throw Object.assign(new Error("Export exceeds 5,000 records. Narrow the date range."), { statusCode: 400 });
    }
    return rows.map(dto);
  }

  return { list, getByReference, exportRows };
}

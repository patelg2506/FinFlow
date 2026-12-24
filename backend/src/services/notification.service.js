import { randomUUID } from "node:crypto";
import { safeDbInteger } from "../utils/walletMoney.js";

const SELECT = `SELECT id, transfer_reference, type, amount_paise,
  UNIX_TIMESTAMP(created_at) AS created_epoch,
  UNIX_TIMESTAMP(read_at) AS read_epoch FROM notifications`;
const date = value => value == null ? null : new Date(Math.round(Number(value) * 1000)).toISOString();
const dto = row => ({
  id: row.id, transferReference: row.transfer_reference, type: row.type,
  amountPaise: safeDbInteger(row.amount_paise), currency: "INR",
  createdAt: date(row.created_epoch), readAt: date(row.read_epoch),
});

// Same connection and transaction as the Step 15 receipt and ledger.
export async function persistTransferNotifications(db, { reference, senderId, recipientId, amountPaise }) {
  await db.execute(`INSERT INTO notifications (id, user_id, transfer_reference, type, amount_paise)
    VALUES (?, ?, ?, 'TRANSFER_SENT', ?), (?, ?, ?, 'TRANSFER_RECEIVED', ?)`,
  [randomUUID(), senderId, reference, amountPaise, randomUUID(), recipientId, reference, amountPaise]);
}

export function createNotificationService(pool) {
  async function list(userId, { page, limit, unread }) {
    const connection = await pool.getConnection();
    let discard = false;
    try {
      await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
      const [counts] = await connection.execute(
        "SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND read_at IS NULL", [userId]);
      const [rows] = await connection.query(
        SELECT + " WHERE user_id = ?" + (unread ? " AND read_at IS NULL" : "") +
        " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?", [userId, limit + 1, (page - 1) * limit]);
      const result = { items: rows.slice(0, limit).map(dto), unreadCount: safeDbInteger(counts[0].total),
        pagination: { page, limit, hasPreviousPage: page > 1, hasNextPage: rows.length > limit } };
      await connection.commit();
      return result;
    } catch (error) {
      try { await connection.rollback(); } catch { discard = true; connection.destroy(); }
      throw error;
    } finally { if (!discard) connection.release(); }
  }

  async function markRead(userId, id) {
    const [result] = await pool.execute(
      "UPDATE notifications SET read_at = CURRENT_TIMESTAMP(3) WHERE user_id = ? AND id = ? AND read_at IS NULL", [userId, id]);
    const [rows] = await pool.execute(SELECT + " WHERE user_id = ? AND id = ?", [userId, id]);
    if (!rows.length) throw Object.assign(new Error("Notification not found"), { statusCode: 404 });
    return { item: dto(rows[0]), changed: result.affectedRows > 0 };
  }

  async function markAllRead(userId) {
    const [result] = await pool.execute(
      "UPDATE notifications SET read_at = CURRENT_TIMESTAMP(3) WHERE user_id = ? AND read_at IS NULL", [userId]);
    return { updatedCount: safeDbInteger(result.affectedRows) };
  }
  return { list, markRead, markAllRead };
}

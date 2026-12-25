import { randomUUID } from "node:crypto";
import { safeDbInteger, MIN_TOP_UP_PAISE, MAX_TOP_UP_PAISE, MAX_BALANCE_PAISE } from "../utils/walletMoney.js";

function failure(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

const SELECT = `SELECT reference, sender_user_id, recipient_user_id, beneficiary_id,
  recipient_nickname, recipient_email, debit_reference, credit_reference, amount_paise,
  sender_balance_after_paise, recipient_balance_after_paise,
  UNIX_TIMESTAMP(created_at) AS created_epoch FROM wallet_transfers`;

function dto(row, userId) {
  const sent = row.sender_user_id === userId;
  return {
    reference: row.reference, direction: sent ? "SENT" : "RECEIVED",
    // Share the sender's own saved contact label only with the sender.
    counterparty: sent ? row.recipient_nickname : "FinFlow sender",
    ...(sent ? { recipientEmail: row.recipient_email } : {}),
    amountPaise: safeDbInteger(row.amount_paise), currency: "INR", status: "SUCCESS",
    balanceAfterPaise: safeDbInteger(sent ? row.sender_balance_after_paise : row.recipient_balance_after_paise),
    ledgerReference: sent ? row.debit_reference : row.credit_reference,
    createdAt: new Date(Math.round(Number(row.created_epoch) * 1000)).toISOString(),
  };
}

function replay(row, senderId, request) {
  if (row.beneficiary_id !== request.beneficiaryId || safeDbInteger(row.amount_paise) !== request.amountPaise) {
    throw failure(409, "Idempotency key already used for a different transfer");
  }
  return { replayed: true, transfer: dto(row, senderId) };
}

// Both wallets, both ledger entries and the transfer receipt share one MySQL transaction.
export function createTransferService(pool, isActiveRecipient, notifications = null, { checkRisk = null } = {}) {
  async function byKey(db, senderId, key, lock = false) {
    const [rows] = await db.execute(
      SELECT + " WHERE sender_user_id = ? AND idempotency_key = ?" + (lock ? " FOR UPDATE" : ""),
      [senderId, key]
    );
    return rows[0];
  }

  async function beneficiary(db, senderId, id, lock = false) {
    const [rows] = await db.execute(
      "SELECT recipient_user_id, nickname, recipient_email FROM beneficiaries WHERE owner_user_id = ? AND id = ?" +
        (lock ? " FOR UPDATE" : ""),
      [senderId, id]
    );
    return rows[0];
  }

  async function create(senderId, request) {
    const { beneficiaryId, amountPaise, key } = request;
    if (!Number.isSafeInteger(amountPaise) || amountPaise < MIN_TOP_UP_PAISE || amountPaise > MAX_TOP_UP_PAISE) {
      throw failure(400, "Invalid transfer amount");
    }

    // Replay a committed request before consulting a possibly deleted/changed beneficiary.
    const prior = await byKey(pool, senderId, key);
    if (prior) return replay(prior, senderId, request);

    // Discover the recipient before acquiring wallet locks so they can be taken in a stable order.
    const candidate = await beneficiary(pool, senderId, beneficiaryId);
    if (!candidate) {
      // A transfer may have committed just before a beneficiary was removed.
      const completed = await byKey(pool, senderId, key);
      if (completed) return replay(completed, senderId, request);
      throw failure(404, "Beneficiary not found");
    }
    const recipientId = candidate.recipient_user_id;
    if (recipientId === senderId) throw failure(400, "Cannot transfer to yourself");

    const connection = await pool.getConnection();
    let discard = false;
    try {
      await connection.beginTransaction();
      const wallets = new Map();

      // InnoDB takes locks during INSERT ... ON DUPLICATE KEY UPDATE too.
      // Always initialize AND lock each wallet in sorted owner-ID order.
      for (const ownerId of [senderId, recipientId].sort()) {
        await connection.execute(
          "INSERT INTO wallets (id, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = id",
          [randomUUID(), ownerId]
        );
        const [rows] = await connection.execute(
          "SELECT id, currency, balance_paise FROM wallets WHERE user_id = ? FOR UPDATE", [ownerId]
        );
        if (!rows[0]) throw new Error("Wallet initialization failed");
        wallets.set(ownerId, rows[0]);
      }
      const sender = wallets.get(senderId);
      const recipient = wallets.get(recipientId);

      // Re-check under the sender wallet lock: concurrent duplicate requests serialize here.
      const existing = await byKey(connection, senderId, key, true);
      if (existing) {
        const result = replay(existing, senderId, request);
        await connection.commit();
        return result;
      }

      // Shared wallet ledger reserves the sender key across Step 12/13 and 15 mutations.
      const [usedKeys] = await connection.execute(
        "SELECT reference FROM wallet_transactions WHERE wallet_id = ? AND idempotency_key = ? FOR UPDATE",
        [sender.id, key]
      );
      if (usedKeys.length) throw failure(409, "Idempotency key already used for another wallet operation");

      // Lock the contact after both wallet rows. If it was deleted meanwhile, reject.
      const saved = await beneficiary(connection, senderId, beneficiaryId, true);
      if (!saved || saved.recipient_user_id !== recipientId) throw failure(404, "Beneficiary not found");
      // Re-check current MongoDB identity/status and the saved email snapshot.
      if (!(await isActiveRecipient(recipientId, saved.recipient_email))) {
        throw failure(409, "Recipient unavailable or email has changed. Check the saved beneficiary.");
      }
      if (sender.currency !== "INR" || recipient.currency !== "INR") {
        throw failure(409, "Only INR wallet transfers are supported");
      }

      const senderAfter = safeDbInteger(sender.balance_paise) - amountPaise;
      const recipientAfter = safeDbInteger(recipient.balance_paise) + amountPaise;
      if (senderAfter < 0) throw failure(409, "Insufficient wallet balance");
      if (recipientAfter > MAX_BALANCE_PAISE) throw failure(409, "Recipient wallet balance would exceed the demo limit");

      const risk = checkRisk ? await checkRisk(connection, {
        walletId: sender.id, operation: "TRANSFER", amountPaise,
      }) : null;
      await connection.execute("UPDATE wallets SET balance_paise = ? WHERE id = ?", [senderAfter, sender.id]);
      await connection.execute("UPDATE wallets SET balance_paise = ? WHERE id = ?", [recipientAfter, recipient.id]);

      const debitRef = randomUUID();
      const creditRef = randomUUID();
      const ledgerSql = `INSERT INTO wallet_transactions
        (reference, wallet_id, direction, source, amount_paise, balance_after_paise, idempotency_key)
        VALUES (?, ?, ?, ?, ?, ?, ?)`;
      await connection.execute(ledgerSql, [debitRef, sender.id, "DEBIT", "WALLET_TRANSFER", amountPaise, senderAfter, key]);
      // The incoming credit's UUID is internal; do not consume the recipient's client key.
      await connection.execute(ledgerSql, [creditRef, recipient.id, "CREDIT", "WALLET_TRANSFER", amountPaise, recipientAfter, randomUUID()]);

      const reference = randomUUID();
      await connection.execute(
        `INSERT INTO wallet_transfers
          (reference, sender_user_id, recipient_user_id, beneficiary_id, recipient_nickname,
           recipient_email, idempotency_key, debit_reference, credit_reference,
           amount_paise, sender_balance_after_paise, recipient_balance_after_paise)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [reference, senderId, recipientId, beneficiaryId, saved.nickname, saved.recipient_email,
          key, debitRef, creditRef, amountPaise, senderAfter, recipientAfter]
      );

      const [rows] = await connection.execute(SELECT + " WHERE reference = ?", [reference]);
      if (!rows[0]) throw new Error("Transfer receipt missing");
      const transfer = dto(rows[0], senderId);
      // Persist both alerts before committing. Any notification insert error
      // rolls back the entire transfer; never emit for a failed or replayed transfer.
      if (notifications) {
        await notifications.persist(connection, { reference, senderId, recipientId, amountPaise });
      }
      await connection.commit();
      if (notifications) {
        try {
          notifications.publish(senderId, "transfer_sent");
          notifications.publish(recipientId, "transfer_received");
        } catch {
          // Commit already succeeded. Live signal failure must not report a failed transfer.
          console.error("Transfer notification signal failed");
        }
      }
      return { replayed: false, transfer, ...(risk ? { risk } : {}) };
    } catch (error) {
      try { await connection.rollback(); }
      catch { discard = true; connection.destroy(); }
      if (["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error.code)) {
        throw failure(503, "Wallets are busy. Retry with the same Idempotency-Key.");
      }
      throw error;
    } finally {
      if (!discard) connection.release();
    }
  }

  async function getByReference(userId, reference) {
    const [rows] = await pool.execute(
      SELECT + " WHERE reference = ? AND (sender_user_id = ? OR recipient_user_id = ?) LIMIT 1",
      [reference, userId, userId]
    );
    if (!rows.length) throw failure(404, "Transfer not found");
    return dto(rows[0], userId);
  }

  async function getByKey(userId, key) {
    const row = await byKey(pool, userId, key);
    if (!row) throw failure(404, "No committed transfer found for this key");
    return dto(row, userId);
  }

  async function list(userId, { direction, page, limit }) {
    const where = direction === "SENT" ? "sender_user_id = ?" :
      direction === "RECEIVED" ? "recipient_user_id = ?" : "(sender_user_id = ? OR recipient_user_id = ?)";
    const params = direction ? [userId] : [userId, userId];
    const [rows] = await pool.query(SELECT + " WHERE " + where +
      " ORDER BY created_at DESC, reference DESC LIMIT ? OFFSET ?", [...params, limit + 1, (page - 1) * limit]);
    return { transfers: rows.slice(0, limit).map(row => dto(row, userId)),
      pagination: { page, limit, hasPreviousPage: page > 1, hasNextPage: rows.length > limit } };
  }

  return { create, getByReference, getByKey, list };
}

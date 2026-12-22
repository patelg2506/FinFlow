import { randomUUID } from "node:crypto";

const SELECT = `SELECT id, nickname, recipient_email,
  UNIX_TIMESTAMP(created_at) AS created_epoch,
  UNIX_TIMESTAMP(updated_at) AS updated_epoch
  FROM beneficiaries`;

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function dto(row) {
  // No MongoDB IDs, user profiles, or password/session information in the API.
  return {
    id: row.id,
    nickname: row.nickname,
    email: row.recipient_email,
    createdAt: new Date(Math.round(Number(row.created_epoch) * 1000)).toISOString(),
    updatedAt: new Date(Math.round(Number(row.updated_epoch) * 1000)).toISOString(),
  };
}

// Inject the MySQL pool and exact-email active-recipient lookup for unit testing.
export function createBeneficiaryService(pool, findActiveRecipient) {
  async function list(ownerId, { search, page, limit }) {
    let sql = SELECT + " WHERE owner_user_id = ?";
    const params = [ownerId];
    if (search) {
      // LOCATE treats %, _ and other special characters as literal text.
      sql += " AND (LOCATE(?, LOWER(nickname)) > 0 OR LOCATE(?, LOWER(recipient_email)) > 0)";
      params.push(search, search);
    }
    sql += " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?";
    params.push(limit + 1, (page - 1) * limit);
    const [rows] = await pool.query(sql, params);
    return {
      beneficiaries: rows.slice(0, limit).map(dto),
      pagination: { page, limit, hasPreviousPage: page > 1, hasNextPage: rows.length > limit },
    };
  }

  async function getById(ownerId, id) {
    const [rows] = await pool.execute(SELECT + " WHERE owner_user_id = ? AND id = ? LIMIT 1", [ownerId, id]);
    if (!rows.length) throw httpError(404, "Beneficiary not found");
    return dto(rows[0]);
  }

  async function create(ownerId, { nickname, email }) {
    const recipient = await findActiveRecipient(email);
    if (!recipient) throw httpError(404, "Recipient unavailable. Use the email of an active FinFlow account.");
    const recipientId = String(recipient.id);
    if (recipientId === ownerId) throw httpError(400, "You cannot add yourself as a beneficiary");

    const id = randomUUID();
    try {
      await pool.execute(
        `INSERT INTO beneficiaries (id, owner_user_id, recipient_user_id, nickname, recipient_email)
         VALUES (?, ?, ?, ?, ?)`,
        [id, ownerId, recipientId, nickname, email]
      );
    } catch (error) {
      // DB-level unique constraints also handle concurrent duplicate additions.
      if (error.code === "ER_DUP_ENTRY") {
        throw httpError(409, "This recipient is already saved. Remove an outdated entry before adding again.");
      }
      throw error;
    }
    return getById(ownerId, id);
  }

  async function update(ownerId, id, { nickname }) {
    // Recipient identity is immutable. Only the display nickname can be edited.
    await pool.execute(
      "UPDATE beneficiaries SET nickname = ? WHERE owner_user_id = ? AND id = ?",
      [nickname, ownerId, id]
    );
    // Read by owner, including when nickname was unchanged.
    return getById(ownerId, id);
  }

  async function remove(ownerId, id) {
    const [result] = await pool.execute(
      "DELETE FROM beneficiaries WHERE owner_user_id = ? AND id = ?",
      [ownerId, id]
    );
    if (!result.affectedRows) throw httpError(404, "Beneficiary not found");
  }

  return { list, getById, create, update, remove };
}

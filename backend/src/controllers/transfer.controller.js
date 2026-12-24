import User from "../models/User.js";
import { mysqlPool } from "../config/mysql.js";
import { env } from "../config/env.js";
import { persistTransferNotifications } from "../services/notification.service.js";
import { publishNotificationChange } from "../socket/notificationSocket.js";
import { createTransferService } from "../services/transfer.service.js";
import { parseTransfer, parseTransferFilters, parseUuid } from "../validations/transfer.validation.js";

const service = createTransferService(mysqlPool, async (id, email) => {
  return Boolean(await User.exists({ _id: id, email, status: "ACTIVE" }).maxTimeMS(3000));
}, { persist: persistTransferNotifications, publish: publishNotificationChange });

export async function createTransfer(req, res, next) {
  if (!["development", "test"].includes(env.NODE_ENV)) {
    return res.status(403).json({ success: false, message: "Simulated transfers are disabled in this environment." });
  }
  try {
    const data = await service.create(req.user.id, parseTransfer(req.body, req.get("Idempotency-Key")));
    res.status(data.replayed ? 200 : 201).json({
      success: true, message: data.replayed ? "Transfer already processed" : "Simulated transfer successful", data,
    });
  } catch (error) { next(error); }
}

export async function listTransfers(req, res, next) {
  try {
    const result = await service.list(req.user.id, parseTransferFilters(req.query));
    res.json({ success: true, data: result.transfers, pagination: result.pagination });
  } catch (error) { next(error); }
}

export async function transferDetails(req, res, next) {
  try {
    const data = await service.getByReference(req.user.id, parseUuid(req.params.reference));
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

export async function transferByKey(req, res, next) {
  try {
    const data = await service.getByKey(req.user.id, parseUuid(req.params.key, "Idempotency-Key"));
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

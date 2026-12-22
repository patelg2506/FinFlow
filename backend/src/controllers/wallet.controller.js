import { mysqlPool } from "../config/mysql.js";
import { env } from "../config/env.js";
import { createWalletService } from "../services/wallet.service.js";
import {
  addMoneySchema,
  historySchema,
  idempotencyKeySchema,
} from "../validations/wallet.validation.js";

const service = createWalletService(mysqlPool);
const simulationEnabled = env.NODE_ENV === "development" || env.NODE_ENV === "test";

export async function getMyWallet(req, res, next) {
  try {
    const wallet = await service.getWallet(req.user.id);
    res.json({
      success: true,
      data: { ...wallet, simulationEnabled },
    });
  } catch (error) {
    next(error);
  }
}

export async function addMoney(req, res, next) {
  if (!simulationEnabled) {
    return res.status(403).json({
      success: false,
      message: "Simulated credits are disabled outside development and testing.",
    });
  }

  const body = addMoneySchema.safeParse(req.body);
  const key = idempotencyKeySchema.safeParse(req.get("Idempotency-Key"));

  if (!body.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: body.error.issues,
    });
  }

  if (!key.success) {
    return res.status(400).json({
      success: false,
      message: "A valid UUID Idempotency-Key header is required.",
    });
  }

  try {
    const data = await service.creditWallet(req.user.id, body.data.amount, key.data);
    res.status(data.replayed ? 200 : 201).json({
      success: true,
      message: data.replayed ? "Credit already processed" : "Simulated funds added",
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyTransactions(req, res, next) {
  const query = historySchema.safeParse(req.query);
  if (!query.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid pagination parameters",
      errors: query.error.issues,
    });
  }

  try {
    const result = await service.getTransactions(req.user.id, query.data);
    res.json({
      success: true,
      data: result.transactions,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

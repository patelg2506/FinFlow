import { consumeTransactionGrant } from "../mfa/mfaStore.js";
import { checkWalletRisk } from "../security/securityPolicy.js";
import { reportCommittedRisk, reportBlockedRisk } from "../security/securityEvents.js";
import { setAuditEffect } from "../audit/auditCore.js";
import { mysqlPool } from "../config/mysql.js";
import { env } from "../config/env.js";
import { createWalletService } from "../services/wallet.service.js";
import { createTransactionService } from "../services/transaction.service.js";
import { parseTransactionFilters, parseReference } from "../validations/transaction.validation.js";
import { addMoneySchema, idempotencyKeySchema } from "../validations/wallet.validation.js";
import { transactionsToCsv } from "../utils/transactionCsv.js";

const transactions = createTransactionService(mysqlPool);
const wallet = createWalletService(mysqlPool, { checkRisk: checkWalletRisk });

export async function listTransactions(req, res, next) {
  try {
    const result = await transactions.list(req.user.id, parseTransactionFilters(req.query));
    res.json({ success: true, data: result.transactions, pagination: result.pagination });
  } catch (error) { next(error); }
}

export async function transactionDetails(req, res, next) {
  try {
    const data = await transactions.getByReference(req.user.id, parseReference(req.params.reference));
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

export async function exportTransactions(req, res, next) {
  try {
    const rows = await transactions.exportRows(req.user.id, parseTransactionFilters(req.query, { exportMode: true }));
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.attachment("finflow-statement.csv");
    res.type("text/csv; charset=utf-8");
    res.send(transactionsToCsv(rows));
  } catch (error) { next(error); }
}

export async function debitTransaction(req, res, next) {
  if (!["development", "test"].includes(env.NODE_ENV)) {
    return res.status(403).json({ success: false, message: "Simulated debits are disabled in this environment." });
  }
  const body = addMoneySchema.safeParse(req.body);
  const key = idempotencyKeySchema.safeParse(req.get("Idempotency-Key"));
  if (!body.success || !key.success) {
    return res.status(400).json({
      success: false,
      message: body.success ? "A valid UUID Idempotency-Key header is required." : "Enter ₹1–₹50,000 with up to two decimal places.",
    });
  }
  try {
    await consumeTransactionGrant(req,{operation:"DEBIT",amountPaise:body.data.amount,key:key.data});
    const { risk, ...result } = await wallet.debitWallet(req.user.id, body.data.amount, key.data);
    reportCommittedRisk(req, risk, result.transaction.reference);
    setAuditEffect(req, { effect: result.replayed ? "LEDGER_REPLAYED" : "LEDGER_COMMITTED", targetType: "LEDGER", targetId: result.transaction.reference });
    res.status(result.replayed ? 200 : 201).json({
      success: true,
      message: result.replayed ? "Debit already processed" : "Simulated debit completed",
      data: result,
    });
  } catch (error) { reportBlockedRisk(req, error); next(error); }
}

import { setAuditEffect } from "../audit/auditCore.js";
import User from "../models/User.js";
import { mysqlPool } from "../config/mysql.js";
import { createBeneficiaryService } from "../services/beneficiary.service.js";
import {
  parseBeneficiaryFilters, parseBeneficiaryId,
  parseCreateBeneficiary, parseUpdateBeneficiary,
} from "../validations/beneficiary.validation.js";

async function findActiveRecipient(email) {
  // Exact match only; no public user-search API or profile/password/session fields.
  const user = await User.findOne({ email, status: "ACTIVE" }).select("_id").lean();
  return user ? { id: user._id.toString() } : null;
}

const service = createBeneficiaryService(mysqlPool, findActiveRecipient);

export async function listBeneficiaries(req, res, next) {
  try {
    const result = await service.list(req.user.id, parseBeneficiaryFilters(req.query));
    res.json({ success: true, data: result.beneficiaries, pagination: result.pagination });
  } catch (error) { next(error); }
}

export async function getBeneficiary(req, res, next) {
  try {
    const data = await service.getById(req.user.id, parseBeneficiaryId(req.params.id));
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

export async function addBeneficiary(req, res, next) {
  try {
    const data = await service.create(req.user.id, parseCreateBeneficiary(req.body));
    setAuditEffect(req, { effect: "BENEFICIARY_CHANGED", targetType: "BENEFICIARY", targetId: data.id });
    res.status(201).json({ success: true, message: "Beneficiary added", data });
  } catch (error) { next(error); }
}

export async function updateBeneficiary(req, res, next) {
  try {
    const data = await service.update(req.user.id, parseBeneficiaryId(req.params.id), parseUpdateBeneficiary(req.body));
    setAuditEffect(req, { effect: "BENEFICIARY_CHANGED", targetType: "BENEFICIARY", targetId: data.id });
    res.json({ success: true, message: "Beneficiary updated", data });
  } catch (error) { next(error); }
}

export async function deleteBeneficiary(req, res, next) {
  try {
    const id = parseBeneficiaryId(req.params.id);
    await service.remove(req.user.id, id);
    setAuditEffect(req, { effect: "BENEFICIARY_CHANGED", targetType: "BENEFICIARY", targetId: id });
    res.json({ success: true, message: "Beneficiary removed" });
  } catch (error) { next(error); }
}

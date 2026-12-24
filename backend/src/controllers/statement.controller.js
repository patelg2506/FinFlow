import PDFDocument from "pdfkit";
import { mysqlPool } from "../config/mysql.js";
import { createStatementService } from "../services/statement.service.js";
import { parseStatementFilters } from "../validations/statement.validation.js";
import { statementToCsv } from "../utils/statementCsv.js";
import { renderStatementPdf } from "../utils/statementPdf.js";
import { statementFilename } from "../utils/statementFormat.js";

const service = createStatementService(mysqlPool);
export async function getStatement(req, res, next) {
  try {
    const data = await service.preview(req.user.id, parseStatementFilters(req.query));
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

export async function downloadStatementCsv(req, res, next) {
  try {
    const statement = await service.read(req.user.id, parseStatementFilters(req.query, { exportMode: true }));
    const csv = statementToCsv(statement);
    res.attachment(statementFilename(statement.range, "csv"));
    res.type("text/csv; charset=utf-8");
    res.send(csv);
  } catch (error) { next(error); }
}

export async function downloadStatementPdf(req, res, next) {
  try {
    // Buffer a bounded completed document BEFORE sending headers/body. Failures stay JSON.
    const statement = await service.read(req.user.id, parseStatementFilters(req.query, { exportMode: true }));
    const pdf = await renderStatementPdf(PDFDocument, statement);
    if (res.destroyed) return;
    res.attachment(statementFilename(statement.range, "pdf"));
    res.type("application/pdf");
    res.send(pdf);
  } catch (error) { next(error); }
}

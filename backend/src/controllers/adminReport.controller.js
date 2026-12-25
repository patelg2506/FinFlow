import User from "../models/User.js";
import { mysqlPool } from "../config/mysql.js";
import { createAdminReportService } from "../services/adminReport.service.js";
import { parseAdminReportFilters } from "../validations/adminReport.validation.js";
import { adminReportToCsv } from "../utils/adminReportCsv.js";

const service=createAdminReportService(mysqlPool,pipeline=>User.aggregate(pipeline).option({ maxTimeMS:10000 }).exec());
export async function getAdminOverview(req,res,next) {
  try {
    const data=await service.overview(parseAdminReportFilters(req.query));
    res.json({success:true,data});
  } catch(error) { next(error); }
}
export async function getAdminTransactions(req,res,next) {
  try {
    const data=await service.list(parseAdminReportFilters(req.query,{mode:"list"}));
    res.json({success:true,data});
  } catch(error) { next(error); }
}
export async function downloadAdminTransactions(req,res,next) {
  try {
    const filters=parseAdminReportFilters(req.query,{mode:"export"});
    const csv=adminReportToCsv(await service.exportRows(filters));
    if (res.destroyed) return;
    res.attachment(`FinFlow-admin-ledger-${filters.from}-to-${filters.to}.csv`);
    res.type("text/csv; charset=utf-8");
    res.send(csv);
  } catch(error) { next(error); }
}

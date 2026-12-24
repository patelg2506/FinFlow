import { mysqlPool } from "../config/mysql.js";
import { createAnalyticsService } from "../services/analytics.service.js";
import { parseAnalyticsFilters } from "../validations/analytics.validation.js";

const service = createAnalyticsService(mysqlPool);

export async function getAnalyticsOverview(req, res, next) {
  try {
    const filters = parseAnalyticsFilters(req.query);
    const data = await service.overview(req.user.id, filters);
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

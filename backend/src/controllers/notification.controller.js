import { mysqlPool } from "../config/mysql.js";
import { createNotificationService } from "../services/notification.service.js";
import { parseNotificationFilters, parseNotificationId } from "../validations/notification.validation.js";
import { publishNotificationChange } from "../socket/notificationSocket.js";

const service = createNotificationService(mysqlPool);
export async function listNotifications(req, res, next) {
  try {
    const data = await service.list(req.user.id, parseNotificationFilters(req.query));
    res.json({ success: true, data });
  } catch (error) { next(error); }
}
export async function readNotification(req, res, next) {
  try {
    const { item, changed } = await service.markRead(req.user.id, parseNotificationId(req.params.id));
    if (changed) publishNotificationChange(req.user.id, "read");
    res.json({ success: true, data: item });
  } catch (error) { next(error); }
}
export async function readAllNotifications(req, res, next) {
  try {
    const data = await service.markAllRead(req.user.id);
    if (data.updatedCount) publishNotificationChange(req.user.id, "read");
    res.json({ success: true, data });
  } catch (error) { next(error); }
}

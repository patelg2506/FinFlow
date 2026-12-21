import { Router } from "express";
import mongoose from "mongoose";
import { mysqlPool } from "../config/mysql.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const [rows] = await mysqlPool.query("SELECT 1 AS connected");

    res.status(200).json({
      success: true,
      message: "FinFlow API is running",
      timestamp: new Date().toISOString(),
      services: {
        api: "UP",
        mongodb:
          mongoose.connection.readyState === 1
            ? "UP"
            : "DOWN",
        mysql: rows[0].connected === 1 ? "UP" : "DOWN"
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;
import mysql from "mysql2/promise";
import { env } from "./env.js";

export const mysqlPool = mysql.createPool({
  host: env.MYSQL_HOST,
  port: env.MYSQL_PORT,
  user: env.MYSQL_USER,
  password: env.MYSQL_PASSWORD,
  database: env.MYSQL_DATABASE,

  waitForConnections: true,
  connectionLimit: env.MYSQL_CONNECTION_LIMIT,
  queueLimit: 50
});

export const connectMySQL = async () => {
  try {
    const connection = await mysqlPool.getConnection();

    await connection.ping();

    connection.release();

    console.log("MySQL connected successfully");
  } catch (error) {
    console.error("MySQL connection failed:", error.message);
    throw error;
  }
};
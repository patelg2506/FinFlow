import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "production", "test"])
        .default("development"),

    PORT: z.coerce.number().default(5000),

    FRONTEND_URL: z
        .string()
        .url()
        .default("http://localhost:5173"),

    MONGODB_URI: z.string().min(1),

    MYSQL_HOST: z.string().min(1),
    MYSQL_PORT: z.coerce.number().default(3306),
    MYSQL_USER: z.string().min(1),
    MYSQL_PASSWORD: z.string(),
    MYSQL_DATABASE: z.string().min(1),

    MYSQL_CONNECTION_LIMIT: z.coerce.number().default(10),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
    COOKIE_SECURE: z.enum(["true", "false"]).default("false")
        .transform((value) => value === "true"),
    COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("lax"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    console.error("Invalid environment configuration:");
    console.error(result.error.flatten().fieldErrors);
    process.exit(1);
}

export const env = result.data;
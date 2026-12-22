
import { z } from "zod";

export const updateProfileSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Name must contain at least 2 characters")
        .max(80, "Name cannot exceed 80 characters"),
}).strict();

export const changePasswordSchema = z.object({
    currentPassword: z
        .string()
        .min(1, "Current password is required")
        .max(72),

    newPassword: z
        .string()
        .min(8, "Password must contain at least 8 characters")
        .max(72)
        .regex(/[A-Z]/, "Include an uppercase letter")
        .regex(/[a-z]/, "Include a lowercase letter")
        .regex(/[0-9]/, "Include a number")
        .regex(/[^A-Za-z0-9]/, "Include a special character")
        .refine(
            (value) => Buffer.byteLength(value, "utf8") <= 72,
            "Password cannot exceed 72 bytes"
        ),
}).strict();

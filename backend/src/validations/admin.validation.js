
import { z } from "zod";

export const getUsersSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(10),

  search: z.string().trim().max(100).optional(),

  role: z.enum(["USER", "ADMIN"]).optional(),

  status: z.enum(["ACTIVE", "BLOCKED"]).optional(),

  sortBy: z
    .enum(["name", "email", "createdAt"])
    .default("createdAt"),

  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const userIdSchema = z.object({
  id: z.string().regex(/^[a-fA-F0-9]{24}$/, {
    message: "Invalid user ID",
  }),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(["ACTIVE", "BLOCKED"]),
}).strict();

export const updateUserRoleSchema = z.object({
  role: z.enum(["USER", "ADMIN"]),
}).strict();

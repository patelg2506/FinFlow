import { z } from "zod";
import { parseAmountPaise } from "../utils/walletMoney.js";

export const addMoneySchema = z.object({
  amount: z.string().trim().refine((value) => {
    try {
      parseAmountPaise(value);
      return true;
    } catch {
      return false;
    }
  }, "Enter an amount between ₹1 and ₹50,000 with up to two decimals.")
    .transform(parseAmountPaise),
}).strict();

export const idempotencyKeySchema = z.string().uuid()
  .transform((value) => value.toLowerCase());

export const historySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
}).strict();

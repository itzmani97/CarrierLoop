import { z } from "zod";

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
};

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required"),
  contact_info: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  address: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  payment_terms: z.preprocess((val) => val === "" || val === undefined || val === null ? 30 : Number(val), z.number().int().nonnegative().default(30)),
  credit_limit: z.preprocess((val) => val === "" || val === undefined || val === null ? 0 : Number(val), z.number().nonnegative().default(0)),
  insurance_requirements: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  claims_history: z.preprocess(emptyToNull, z.string().trim().nullable().optional())
});

export const mergeSchema = z.object({
  sourceCustomerId: z.preprocess((val) => Number(val), z.number().int().positive("Source customer ID is required")),
  targetCustomerId: z.preprocess((val) => Number(val), z.number().int().positive("Target customer ID is required"))
}).refine((data) => data.sourceCustomerId !== data.targetCustomerId, {
  message: "Source and Target customers must be different",
  path: ["targetCustomerId"]
});


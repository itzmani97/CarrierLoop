import { z } from "zod";

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
};

const nullableAmount = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return null;
  return Number(value);
}, z.number().nonnegative().nullable().optional());

const submissionTargetEnum = z.enum(["broker", "factoring"]);
const invoiceStatusEnum = z.enum(["Draft", "Submitted", "Acknowledged", "Paid", "Overdue"]);
const invoiceTypeEnum = z.enum(["broker", "service"]);
const serviceTypeEnum = z.enum(["Repair", "Maintenance", "Towing", "Storage", "Other"]).nullable().optional();
const lineItemCategoryEnum = z.enum(["parts", "labour", "other"]);

const lineItemSchema = z.object({
  id: z.number().int().positive().optional(),   // existing item (for updates)
  category: lineItemCategoryEnum.default("labour"),
  description: z.string().trim().min(1, "Description is required"),
  quantity: z.preprocess((v) => Number(v) || 1, z.number().positive().default(1)),
  unit_price: z.preprocess((v) => Number(v) || 0, z.number().nonnegative().default(0)),
  sort_order: z.preprocess((v) => Number(v) || 0, z.number().int().default(0)),
});

export const invoiceSchema = z.object({
  invoice_type: invoiceTypeEnum.default("broker").optional(),
  internal_load_number: z.preprocess(emptyToNull, z.string().trim().min(1).nullable().optional()),
  broker_name: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  amount_usd: nullableAmount,
  amount_cad: nullableAmount,
  submitted_to_name: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  submission_target: z.preprocess(emptyToNull, submissionTargetEnum.nullable().optional()),
  status: invoiceStatusEnum.default("Draft").optional(),
  submitted_at: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  due_date: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  customer_id: z.preprocess((val) => {
    if (val === "" || val === undefined || val === null) return null;
    return Number(val);
  }, z.number().int().positive().nullable().optional()),
  // Service invoice fields
  service_type: serviceTypeEnum,
  service_description: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  vehicle_unit: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  vehicle_vin: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  currency: z.preprocess(emptyToNull, z.enum(["USD", "CAD"]).nullable().optional()),
  tax_rate: z.preprocess((v) => { if (v === "" || v === undefined || v === null) return 0; return Number(v); }, z.number().nonnegative().default(0)),
  discount_amount: z.preprocess((v) => { if (v === "" || v === undefined || v === null) return 0; return Number(v); }, z.number().nonnegative().default(0)),
  notes: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  // Line items
  items: z.array(lineItemSchema).optional(),
});

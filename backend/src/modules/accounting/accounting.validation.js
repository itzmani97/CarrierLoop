import { z } from "zod";

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
};

const nullableAmount = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return 0;
  return Number(value);
}, z.number().nonnegative());

const nullableInt = z.preprocess((value) => {
  if (value === "" || value === undefined || value === null) return null;
  return Number(value);
}, z.number().int().positive().nullable().optional());

// ── Payment (AR - money received from customer) ──
export const paymentSchema = z.object({
  invoice_id: z.number().int().positive("Invoice ID is required"),
  amount_usd: nullableAmount,
  amount_cad: nullableAmount,
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  method: z.enum(["bank_transfer", "cheque", "cash", "credit_card", "wire", "eft", "other"], {
    errorMap: () => ({ message: "Invalid payment method" })
  }),
  reference: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().trim().nullable().optional())
}).refine((data) => data.amount_usd > 0 || data.amount_cad > 0, {
  message: "At least one amount (USD or CAD) must be greater than zero"
});

// ── Accounts Payable (money owed to vendor) ──
const apCategories = [
  "Fuel", "Maintenance", "Insurance", "Office Expenses", "Tolls",
  "Parking", "Truck Wash", "Scale Tickets", "Rent", "Utilities", "Other"
];

export const accountsPayableSchema = z.object({
  vendor_name: z.string().trim().min(1, "Vendor name is required"),
  description: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  category: z.enum(apCategories, {
    errorMap: () => ({ message: "Invalid expense category" })
  }),
  amount_usd: nullableAmount,
  amount_cad: nullableAmount,
  reference_number: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  invoice_date: z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Due date must be in YYYY-MM-DD format"),
  status: z.enum(["Pending", "Paid", "Overdue", "Cancelled"]).default("Pending").optional(),
  unit_number: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().trim().nullable().optional())
}).refine((data) => data.amount_usd > 0 || data.amount_cad > 0, {
  message: "At least one amount (USD or CAD) must be greater than zero"
});

// ── Vendor Payment (money paid to vendor) ──
export const vendorPaymentSchema = z.object({
  payable_id: z.number().int().positive("Payable ID is required"),
  amount_usd: nullableAmount,
  amount_cad: nullableAmount,
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  method: z.enum(["bank_transfer", "cheque", "cash", "credit_card", "wire", "eft", "other"], {
    errorMap: () => ({ message: "Invalid payment method" })
  }),
  reference: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  bank_account_id: nullableInt,
  notes: z.preprocess(emptyToNull, z.string().trim().nullable().optional())
}).refine((data) => data.amount_usd > 0 || data.amount_cad > 0, {
  message: "At least one amount (USD or CAD) must be greater than zero"
});

// ── Bank Account ──
export const bankAccountSchema = z.object({
  name: z.string().trim().min(1, "Account name is required"),
  account_type: z.enum(["chequing", "savings", "credit_card", "cash", "other"], {
    errorMap: () => ({ message: "Invalid account type" })
  }),
  currency: z.enum(["USD", "CAD"]).default("USD"),
  opening_balance: nullableAmount,
  institution: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  account_number_last4: z.preprocess(emptyToNull, z.string().trim().max(4).nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().trim().nullable().optional())
});

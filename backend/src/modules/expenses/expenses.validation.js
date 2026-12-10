import { z } from "zod";

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
};

const expenseCategories = [
  "Fuel",
  "Maintenance",
  "Tolls",
  "Scale Tickets",
  "Parking",
  "Truck Wash",
  "Office Expenses",
  "Insurance",
  "Repairs",
  "Permits",
  "Other"
];

export const expenseSchema = z.object({
  category: z.enum(expenseCategories, {
    errorMap: () => ({ message: "Invalid expense category" })
  }),
  amount: z.preprocess((val) => {
    if (val === "" || val === undefined || val === null) return 0;
    return Number(val);
  }, z.number().positive("Amount must be greater than zero")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  unit_number: z.string().trim().min(1, "Unit number is required"),
  description: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  vendor_name: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  currency: z.enum(["USD", "CAD"]).default("USD")
});

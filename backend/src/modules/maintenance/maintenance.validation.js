import { z } from "zod";

export const maintenanceSchema = z.object({
  service_date: z.string().trim().min(1),
  unit_number: z.string().trim().min(1),
  total_amount: z.number().nonnegative(),
  description: z.string().trim().min(2),
  odometer: z.number().int().nonnegative().optional().nullable(),
  vendor_name: z.string().trim().optional().nullable(),
  currency: z.enum(["USD", "CAD"]).default("CAD")
});

export const reminderSchema = z.object({
  unit_number: z.string().trim().min(1),
  service_type: z.string().trim().min(2),
  due_date: z.string().trim().nullable().optional(),
  due_odometer: z.number().int().nonnegative().optional().nullable(),
  notes: z.string().trim().optional().nullable()
});

export const vendorSchema = z.object({
  name: z.string().trim().min(1, "Vendor name is required"),
  contact_info: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  is_active: z.boolean().optional()
});

import { z } from "zod";

export const truckSchema = z.object({
  unit_number: z.string().min(2),
  vin: z.string().trim().length(17).optional().nullable(),
  plate: z.string().trim().max(20).optional().nullable(),
  tag_number: z.string().trim().max(50).optional().nullable(),
  truck_type: z.enum(["cross_border", "local_delivery", "spare"]),
  status: z.enum(["available", "assigned", "maintenance", "in_transit", "idle"]),
  annual_inspection_expiry: z.string().optional().nullable(),
  registration_expiry: z.string().optional().nullable(),
  insurance_expiry: z.string().optional().nullable(),
  service_due_date: z.string().optional().nullable()
});

export const trailerSchema = z.object({
  trailer_number: z.string().min(2),
  vin: z.string().trim().length(17).optional().nullable(),
  plate: z.string().trim().max(20).optional().nullable(),
  status: z.enum(["available", "assigned", "maintenance", "in_transit", "idle"]),
  trailer_year: z.number().int().min(1900).max(2100).optional().nullable(),
  annual_inspection_expiry: z.string().optional().nullable(),
  registration_expiry: z.string().optional().nullable(),
  insurance_expiry: z.string().optional().nullable(),
  service_due_date: z.string().optional().nullable()
});


export const driverSchema = z.object({
  full_name: z.string().min(2),
  phone: z.string().min(7),
  email: z.string().email().optional().nullable(),
  status: z.enum(["available", "assigned", "off_duty", "resigned", "left_company", "terminated"]).default("available"),
  default_truck_id: z.number().int().positive().nullable().optional(),
  pay_type: z.enum(["per_mile", "percentage", "flat"]).default("per_mile"),
  pay_value: z.number().nonnegative().default(0.65),
  date_of_birth: z.string().optional().nullable(),
  drivers_license: z.string().optional().nullable(),
  license_expiry: z.string().optional().nullable(),
  joining_date: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  corporation_name: z.string().optional().nullable(),
  corporation_number: z.string().optional().nullable(),
  tracker_id: z.string().optional().nullable()
});

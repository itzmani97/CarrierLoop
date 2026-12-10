import { z } from "zod";

export const profitabilityInputSchema = z.object({
  detention: z.number().nonnegative().default(0),
  layover: z.number().nonnegative().default(0),
  fuel_cost_per_mile: z.number().nonnegative().default(0.72),
  driver_pay_override: z.number().nonnegative().nullable().optional()
});

export const driverPayConfigSchema = z.object({
  mode: z.enum(["per_mile", "percentage", "flat"]),
  value: z.number().nonnegative()
});

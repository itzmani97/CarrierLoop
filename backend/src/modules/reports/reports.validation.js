import { z } from "zod";

const windowEnum = z.enum(["today", "tomorrow", "7d", "all", "custom"]);
const loadStageEnum = z.enum([
  "Booked",
  "Going to pickup",
  "at pickup",
  "Manifest pending",
  "Entry pending",
  "in yard",
  "Going to delivery",
  "At Delivery",
  "Delivered",
  "invoiced",
  "Cancelled"
]);
const currencyEnum = z.enum(["USD", "CAD"]);

const emptyToUndefined = (value) => (value === "" ? undefined : value);
const optionalText = z.preprocess(emptyToUndefined, z.string().trim().min(1).optional());
const optionalInt = z.preprocess(emptyToUndefined, z.number().int().positive().optional());

export const loadsPdfSchema = z.object({
  window: windowEnum.default("today"),
  date_from: z.preprocess(emptyToUndefined, z.string().optional()),
  date_to: z.preprocess(emptyToUndefined, z.string().optional()),
  stage: z.preprocess(emptyToUndefined, loadStageEnum.optional()),
  currency: z.preprocess(emptyToUndefined, currencyEnum.optional()),
  broker_name: optionalText,
  pickup_city: optionalText,
  delivery_city: optionalText,
  driver_id: optionalInt,
  truck_id: optionalInt,
  trailer_id: optionalInt
});



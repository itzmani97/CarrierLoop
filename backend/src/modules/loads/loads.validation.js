import { z } from "zod";

const LOAD_STAGES = [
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
];

const LEGACY_STAGE_MAP = new Map([
  ["booked", "Booked"],
  ["going to pickup", "Going to pickup"],
  ["at pickup", "at pickup"],
  ["manifest pending", "Manifest pending"],
  ["entry pending", "Entry pending"],
  ["in yard", "in yard"],
  ["going to delivery", "Going to delivery"],
  ["at delivery", "At Delivery"],
  ["delivered", "Delivered"],
  ["invoiced", "invoiced"],
  ["cancelled", "Cancelled"],
  ["assigned", "Going to pickup"],
  ["dispatched", "Going to pickup"],
  ["picked up", "Manifest pending"],
  ["in transit", "Going to delivery"],
  ["custom cleared", "Going to delivery"],
  ["at border", "Entry pending"],
  ["paid", "invoiced"],
  ["on hold", "Manifest pending"]
]);

function normalizeStage(value) {
  if (typeof value !== "string") return value;
  const normalized = LEGACY_STAGE_MAP.get(value.trim().toLowerCase());
  return normalized || value.trim();
}

export const stageEnum = z.enum(LOAD_STAGES);
export const currencyEnum = z.enum(["USD", "CAD"]);
export const invoiceSubmissionTargetEnum = z.enum(["broker", "factoring"]);

const emptyToNull = (value) => (value === "" ? null : value);
const nullableInt = z.preprocess(emptyToNull, z.number().int().positive().nullable().optional());
const nullableDateTime = z.preprocess(emptyToNull, z.string().datetime().nullable().optional());
const nullableBroker = z.preprocess(emptyToNull, z.string().min(2).nullable().optional());
const nullableInternalLoadNumber = z.preprocess(emptyToNull, z.string().min(1).max(100).nullable().optional());
const normalizedStage = z.preprocess(normalizeStage, stageEnum);

export const loadSchema = z.object({
  load_id: z.string().min(3),
  internal_load_number: nullableInternalLoadNumber,
  pu_number: z.preprocess(emptyToNull, z.string().nullable().optional()),
  broker_name: z.string().min(2),
  pickup_city: z.string().min(2),
  pickup_address: z.preprocess(emptyToNull, z.string().nullable().optional()),
  pickup_datetime: z.string().datetime(),
  pickup_window_end: nullableDateTime,
  delivery_city: z.string().min(2),
  delivery_address: z.preprocess(emptyToNull, z.string().nullable().optional()),
  delivery_datetime: z.string().datetime(),
  delivery_window_end: nullableDateTime,
  rate: z.number().nonnegative(),
  currency: currencyEnum.default("USD"),
  miles: z.number().nonnegative(),
  empty_miles: z.preprocess((val) => (val === "" || val === undefined || val === null ? 0 : Number(val)), z.number().nonnegative()).default(0).optional(),
  pars_paps: z.preprocess(emptyToNull, z.string().nullable().optional()),
  customs_broker: nullableBroker,
  assigned_truck: nullableInt,
  assigned_trailer: nullableInt,
  assigned_driver: nullableInt,
  stage: z.preprocess((value) => (value === undefined ? "Booked" : normalizeStage(value)), stageEnum),
  border_eta: nullableDateTime,
  customs_cleared_at: nullableDateTime,
  invoice_submission_target: z.preprocess(emptyToNull, invoiceSubmissionTargetEnum.nullable().optional()),
  invoice_submitted_at: nullableDateTime,
  is_reefer: z.boolean().default(false).optional(),
  is_hazmat: z.boolean().default(false).optional(),
  is_team: z.boolean().default(false).optional(),
  is_high_priority: z.boolean().default(false).optional(),
  is_border_crossing: z.boolean().default(false).optional(),
  is_split: z.boolean().default(false).optional(),
  customer_id: z.preprocess((val) => {
    if (val === "" || val === undefined || val === null) return null;
    return Number(val);
  }, z.number().int().positive().nullable().optional())
});

export const autoLoadSchema = z.object({
  load: loadSchema
});

export const assignSchema = z.object({
  assigned_truck: nullableInt,
  assigned_trailer: nullableInt,
  assigned_driver: nullableInt
});

export const relayHandoffSchema = z.object({
  location: z.string().min(2),
  new_driver_id: z.number().int().positive(),
  new_truck_id: nullableInt,
  note: z.preprocess(emptyToNull, z.string().min(2).nullable().optional())
});

export const stageSchema = z.object({
  stage: normalizedStage,
  customs_cleared_at: z.string().datetime().nullable().optional()
});

export const trailerSwitchSchema = z.object({
  new_trailer_id: z.number().int().positive(),
  reason: z.string().min(3)
});



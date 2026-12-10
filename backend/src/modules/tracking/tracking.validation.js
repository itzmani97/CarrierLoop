import { z } from "zod";

export const checkInSchema = z.object({
  load_id: z.number().int().positive(),
  driver_id: z.number().int().positive(),
  location: z.string().min(2),
  notes: z.string().min(2)
});

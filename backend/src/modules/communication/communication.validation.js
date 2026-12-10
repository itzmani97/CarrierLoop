import { z } from "zod";

export const communicationSchema = z.object({
  load_id: z.number().int().positive(),
  note_type: z.enum(["note", "communication"]),
  message: z.string().min(2)
});

export const communicationUpdateSchema = z.object({
  message: z.string().min(2)
});

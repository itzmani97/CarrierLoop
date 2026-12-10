import { z } from "zod";

export const extractionSchema = z.object({
  email_text: z.string().min(10)
});

export const fileExtractionSchema = z.object({
  file: z.string().min(1),
  fileName: z.string().optional()
});

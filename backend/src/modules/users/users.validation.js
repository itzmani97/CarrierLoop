import { z } from "zod";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const userCreateSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email(),
  password: z.string().min(6),
  role: z.string().trim().min(1),
  whatsapp_number: z.string().trim().max(30).optional().nullable(),
  is_active: z.boolean().optional().default(true)
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email(),
  role: z.string().trim().min(1),
  whatsapp_number: z.string().trim().max(30).optional().nullable(),
  is_active: z.boolean()
});

export const passwordResetSchema = z.object({
  password: z.string().min(6)
});

export const rolePermissionsSchema = z.object({
  permissions: z.preprocess(emptyToUndefined, z.array(z.string().trim().min(1)).default([]))
});

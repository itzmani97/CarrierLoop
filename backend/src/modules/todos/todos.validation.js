import { z } from "zod";

export const createTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  category: z.enum(["general", "broker_followup", "driver_followup", "billing", "compliance", "other"]).optional().default("general"),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional().default("medium"),
  status: z.enum(["todo", "in_progress", "waiting", "completed"]).optional().default("todo"),
  follow_up_date: z.string().nullable().optional(),
  contact_name: z.string().nullable().optional(),
  contact_phone: z.string().nullable().optional(),
  contact_email: z.string().nullable().optional(),
  load_id: z.string().nullable().optional(),
  assigned_to: z.string().uuid().nullable().optional()
});

export const updateTodoSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  completed: z.boolean().optional(),
  category: z.enum(["general", "broker_followup", "driver_followup", "billing", "compliance", "other"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  status: z.enum(["todo", "in_progress", "waiting", "completed"]).optional(),
  follow_up_date: z.string().nullable().optional(),
  contact_name: z.string().nullable().optional(),
  contact_phone: z.string().nullable().optional(),
  contact_email: z.string().nullable().optional(),
  load_id: z.string().nullable().optional(),
  assigned_to: z.string().uuid().nullable().optional()
});

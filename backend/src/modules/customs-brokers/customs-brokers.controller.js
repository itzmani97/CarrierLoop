import * as service from "./customs-brokers.service.js";
import { z } from "zod";

// Zod schemas for input validation
export const brokerSchema = z.object({
  name: z.string().min(2).max(255)
});

export const emailSchema = z.object({
  broker_id: z.number().int().positive().optional(),
  type: z.enum(["PARS", "PAPS"]),
  email: z.string().email().max(255)
});

export async function getBrokers(req, res, next) {
  try {
    const list = await service.listBrokers();
    return res.json(list);
  } catch (err) {
    next(err);
  }
}

export async function createBroker(req, res, next) {
  try {
    const validated = brokerSchema.parse(req.body);
    const newBroker = await service.createBroker(validated);
    return res.status(201).json(newBroker);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    next(err);
  }
}

export async function updateBroker(req, res, next) {
  try {
    const { id } = req.params;
    const validated = brokerSchema.parse(req.body);
    const updated = await service.updateBroker(Number(id), validated);
    if (!updated) {
      return res.status(404).json({ error: "Broker not found" });
    }
    return res.json(updated);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    next(err);
  }
}

export async function deleteBroker(req, res, next) {
  try {
    const { id } = req.params;
    const deleted = await service.deleteBroker(Number(id));
    if (!deleted) {
      return res.status(404).json({ error: "Broker not found" });
    }
    return res.json({ success: true, id: deleted.id });
  } catch (err) {
    next(err);
  }
}

export async function addBrokerEmail(req, res, next) {
  try {
    const schema = emailSchema.extend({
      broker_id: z.number().int().positive()
    });
    const validated = schema.parse(req.body);
    const newEmail = await service.addBrokerEmail(validated);
    return res.status(201).json(newEmail);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    next(err);
  }
}

export async function updateBrokerEmail(req, res, next) {
  try {
    const { id } = req.params;
    const validated = emailSchema.parse(req.body);
    const updated = await service.updateBrokerEmail(Number(id), validated);
    if (!updated) {
      return res.status(404).json({ error: "Email contact not found" });
    }
    return res.json(updated);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    next(err);
  }
}

export async function deleteBrokerEmail(req, res, next) {
  try {
    const { id } = req.params;
    const deleted = await service.deleteBrokerEmail(Number(id));
    if (!deleted) {
      return res.status(404).json({ error: "Email contact not found" });
    }
    return res.json({ success: true, id: deleted.id });
  } catch (err) {
    next(err);
  }
}

import * as maintenanceService from "./maintenance.service.js";
import { emitDataUpdate } from "../../socket.js";

function parseId(idParam) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid id");
    error.status = 400;
    throw error;
  }
  return id;
}

export const maintenanceController = {
  async list(req, res, next) {
    try {
      const result = await maintenanceService.list();
      return res.json(result.rows);
    } catch (error) {
      return next(error);
    }
  },
  async get(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await maintenanceService.get(id);
      if (!result.rows[0]) return res.status(404).json({ message: "Maintenance record not found" });
      return res.json(result.rows[0]);
    } catch (error) {
      return next(error);
    }
  },
  async create(req, res, next) {
    try {
      const result = await maintenanceService.create(req.validatedBody);
      emitDataUpdate();
      return res.status(201).json(result.rows[0]);
    } catch (error) {
      return next(error);
    }
  },
  async update(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await maintenanceService.update(id, req.validatedBody);
      if (!result) return res.status(404).json({ message: "Maintenance record not found" });
      emitDataUpdate();
      return res.json(result.rows[0]);
    } catch (error) {
      return next(error);
    }
  },
  async remove(req, res, next) {
    try {
      const id = parseId(req.params.id);
      await maintenanceService.remove(id);
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  },
  async listReminders(req, res, next) {
    try {
      const result = await maintenanceService.listReminders();
      return res.json(result.rows);
    } catch (error) {
      return next(error);
    }
  },
  async createReminder(req, res, next) {
    try {
      const result = await maintenanceService.createReminder(req.validatedBody);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) {
      return next(error);
    }
  },
  async completeReminder(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await maintenanceService.completeReminder(id);
      if (!result) return res.status(404).json({ message: "Reminder not found" });
      emitDataUpdate();
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async removeReminder(req, res, next) {
    try {
      const id = parseId(req.params.id);
      await maintenanceService.removeReminder(id);
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  },

  // ── Vendors ──
  async listVendors(req, res, next) {
    try {
      const result = await maintenanceService.listVendors();
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async getVendor(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await maintenanceService.getVendor(id);
      if (!result) return res.status(404).json({ message: "Vendor not found" });
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async createVendor(req, res, next) {
    try {
      const result = await maintenanceService.createVendor(req.validatedBody);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) {
      return next(error);
    }
  },
  async updateVendor(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await maintenanceService.updateVendor(id, req.validatedBody);
      if (!result) return res.status(404).json({ message: "Vendor not found" });
      emitDataUpdate();
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async removeVendor(req, res, next) {
    try {
      const id = parseId(req.params.id);
      await maintenanceService.removeVendor(id);
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }
};

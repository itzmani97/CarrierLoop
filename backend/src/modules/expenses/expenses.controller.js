import * as expensesService from "./expenses.service.js";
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

function parseLimit(limitParam) {
  if (limitParam == null || limitParam === "") return null;
  if (String(limitParam).toLowerCase() === "all") return null;

  const limit = Number(limitParam);
  if (!Number.isInteger(limit) || limit <= 0) {
    const error = new Error("Invalid limit");
    error.status = 400;
    throw error;
  }

  return limit;
}

export const expensesController = {
  async list(req, res, next) {
    try {
      const result = await expensesService.list(parseLimit(req.query.limit));
      return res.json(result.rows);
    } catch (error) {
      return next(error);
    }
  },
  async get(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await expensesService.get(id);
      if (!result) return res.status(404).json({ message: "Expense not found" });
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async create(req, res, next) {
    try {
      const result = await expensesService.create(req.validatedBody);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) {
      return next(error);
    }
  },
  async update(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await expensesService.update(id, req.validatedBody);
      if (!result) return res.status(404).json({ message: "Expense not found" });
      emitDataUpdate();
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async remove(req, res, next) {
    try {
      const id = parseId(req.params.id);
      await expensesService.remove(id);
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }
};

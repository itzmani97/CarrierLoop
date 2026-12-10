import * as fleetService from "./fleet.service.js";
import { emitDataUpdate } from "../../socket.js";
import { invalidateFleetCache } from "../workspace/workspace.service.js";

function parseId(idParam) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid id");
    error.status = 400;
    throw error;
  }
  return id;
}

export function createCrudController(entity) {
  return {
    async list(req, res, next) {
      try {
        const result = await fleetService.list(entity);
        return res.json(result.rows);
      } catch (error) {
        return next(error);
      }
    },
    async get(req, res, next) {
      try {
        const id = parseId(req.params.id);
        const result = await fleetService.get(entity, id);
        if (!result.rows[0]) return res.status(404).json({ message: `${entity.slice(0, -1)} not found` });
        return res.json(result.rows[0]);
      } catch (error) {
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        const item = await fleetService.create(entity, req.validatedBody);
        invalidateFleetCache();
        emitDataUpdate();
        return res.status(201).json(item);
      } catch (error) {
        return next(error);
      }
    },
    async update(req, res, next) {
      try {
        const id = parseId(req.params.id);
        const item = await fleetService.update(entity, id, req.validatedBody);
        if (!item) return res.status(404).json({ message: `${entity.slice(0, -1)} not found` });
        invalidateFleetCache();
        emitDataUpdate();
        return res.json(item);
      } catch (error) {
        return next(error);
      }
    },
    async remove(req, res, next) {
      try {
        const id = parseId(req.params.id);
        await fleetService.remove(entity, id);
        invalidateFleetCache();
        emitDataUpdate();
        return res.status(204).send();
      } catch (error) {
        return next(error);
      }
    }
  };
}

export async function getFleetLocations(req, res, next) {
  try {
    const result = await fleetService.getFleetLocations();
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
}

import * as trackingService from "./tracking.service.js";

export async function addCheckIn(req, res, next) {
  try {
    const item = await trackingService.addCheckIn(req.validatedBody);
    return res.status(201).json(item);
  } catch (error) {
    return next(error);
  }
}

export async function listCheckIns(req, res, next) {
  try {
    const loadId = req.query.load_id ? Number(req.query.load_id) : null;
    const result = await trackingService.listCheckIns(loadId);
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
}

export async function followUpFlags(req, res, next) {
  try {
    const result = await trackingService.followUpFlags();
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
}

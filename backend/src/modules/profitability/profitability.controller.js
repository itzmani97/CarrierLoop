import * as profitabilityService from "./profitability.service.js";

const parseId = (v) => {
  const id = Number(v);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid id");
    error.status = 400;
    throw error;
  }
  return id;
};

export async function calculate(req, res, next) {
  try {
    const id = parseId(req.params.loadId);
    const data = await profitabilityService.calculateLoadProfitability(id, req.validatedBody);
    if (!data) return res.status(404).json({ message: "Load not found" });
    return res.json(data);
  } catch (error) {
    return next(error);
  }
}

export async function getLoadProfitability(req, res, next) {
  try {
    const id = parseId(req.params.loadId);
    const result = await profitabilityService.getLoadProfitability(id);
    if (!result.rows[0]) return res.status(404).json({ message: "Profitability not found for load" });
    return res.json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
}

export async function updateDriverPayConfig(req, res, next) {
  try {
    const driverId = parseId(req.params.driverId);
    const item = await profitabilityService.updateDriverPayConfig(
      driverId,
      req.validatedBody.mode,
      req.validatedBody.value
    );
    if (!item) return res.status(404).json({ message: "Driver not found" });
    return res.json(item);
  } catch (error) {
    return next(error);
  }
}

export async function truckMonthlyProfit(req, res, next) {
  try {
    const result = await profitabilityService.truckMonthlyProfit(req.query.month || null);
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
}

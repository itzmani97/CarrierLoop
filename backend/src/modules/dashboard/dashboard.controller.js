import { summary, getDailySchedule as fetchDailySchedule, ownerSummary, accountantSummary } from "./dashboard.service.js";
import { getCachedDashboard, setCachedDashboard, getCachedSchedule, setCachedSchedule } from "../../utils/dashboard-cache.js";

export async function getSummary(req, res, next) {
  try {
    const windowVal = req.query.window || "today";
    const dateVal = req.query.date || null;

    const cached = getCachedDashboard(windowVal, dateVal);
    if (cached) {
      return res.json(cached);
    }

    const result = await summary(windowVal, dateVal);
    setCachedDashboard(windowVal, dateVal, result);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getDailySchedule(req, res, next) {
  try {
    const dateVal = req.query.date || "";

    const cached = getCachedSchedule(dateVal);
    if (cached) {
      return res.json(cached);
    }

    const result = await fetchDailySchedule(dateVal);
    setCachedSchedule(dateVal, result);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getOwnerSummary(req, res, next) {
  try {
    const result = await ownerSummary();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getAccountantSummary(req, res, next) {
  try {
    const result = await accountantSummary();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

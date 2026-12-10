import { fetchLoadsForReport, fetchLoadsReportData, streamLoadsPdf, getTruckProfitability } from "./reports.service.js";

export async function loadsViewReport(req, res, next) {
  try {
    const filters = req.validatedBody;
    const report = await fetchLoadsReportData(filters);
    res.json(report);
  } catch (error) {
    next(error);
  }
}

export async function loadsPdfReport(req, res, next) {
  try {
    const filters = req.validatedBody;
    const rows = await fetchLoadsForReport(filters);
    streamLoadsPdf(res, filters, rows);
  } catch (error) {
    next(error);
  }
}

export async function truckProfitabilityReport(req, res, next) {
  try {
    const month = req.query.month || null;
    const report = await getTruckProfitability(month);
    res.json(report.rows);
  } catch (error) {
    next(error);
  }
}

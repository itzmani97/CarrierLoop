import * as tollsService from "./tolls.service.js";
import { generateTollsUnitPdf } from "./tolls.pdf.js";
import { query } from "../../db/pool.js";
import { resolveOrganizationBranding } from "../../utils/pdfBranding.js";

export async function previewTolls(req, res, next) {
  try {
    const { csv_content, exchange_rate } = req.body;
    if (!csv_content || typeof csv_content !== "string") {
      return res.status(400).json({ message: "csv_content string is required." });
    }
    const result = await tollsService.parseAndPreviewTolls(
      csv_content,
      exchange_rate || 1.40,
      req.organizationId
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function importTolls(req, res, next) {
  try {
    const { transactions, exchange_rate } = req.body;
    if (!Array.isArray(transactions) || transactions.length === 0) {
      return res.status(400).json({ message: "transactions array is required." });
    }
    const result = await tollsService.importTolls(
      transactions,
      exchange_rate || 1.40,
      req.organizationId
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listTolls(req, res, next) {
  try {
    const { month, start_date, end_date, truck_id, unassigned_only, limit } = req.query;
    const result = await tollsService.listTolls({
      month: month || null,
      startDate: start_date || null,
      endDate: end_date || null,
      truckId: truck_id ? parseInt(truck_id, 10) : null,
      unassignedOnly: unassigned_only === "true",
      limit: limit ? parseInt(limit, 10) : 1000,
      organizationId: req.organizationId
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getUnassignedTags(req, res, next) {
  try {
    const result = await tollsService.getUnassignedTagsSummary(req.organizationId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function syncTag(req, res, next) {
  try {
    const { tag_number, truck_id, unit_number } = req.body;
    if (!tag_number || !truck_id || !unit_number) {
      return res.status(400).json({ message: "tag_number, truck_id, and unit_number are required." });
    }
    const updatedCount = await tollsService.syncUnassignedTolls(tag_number, truck_id, unit_number);
    res.json({ success: true, updated_count: updatedCount });
  } catch (err) {
    next(err);
  }
}

export async function exportTollsUnitPdf(req, res, next) {
  try {
    const { month, start_date, end_date, truck_id } = req.query;
    const truckIdInt = truck_id ? parseInt(truck_id, 10) : null;
    
    let truck = null;
    if (truckIdInt) {
      const tRes = await query("SELECT id, unit_number, tag_number, plate, vin FROM trucks WHERE id = $1", [truckIdInt]);
      if (tRes.rows.length > 0) truck = tRes.rows[0];
    }

    const result = await tollsService.listTolls({
      month: month || null,
      startDate: start_date || null,
      endDate: end_date || null,
      truckId: truckIdInt,
      limit: 5000,
      organizationId: req.organizationId
    });

    const unitStr = truck ? `unit_${truck.unit_number}` : "fleet_all_units";
    const dateRangeStr = start_date && end_date ? `${start_date}_to_${end_date}` : (month || "all");
    const filename = `toll_statement_${unitStr}_${dateRangeStr}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const branding = await resolveOrganizationBranding(req.organizationId);

    generateTollsUnitPdf(res, {
      truck,
      startDate: start_date || null,
      endDate: end_date || null,
      month: month || null,
      rows: result.rows || [],
      summary: result.summary || {},
      company: branding,
      logoBuffer: branding.logoBuffer
    });
  } catch (err) {
    next(err);
  }
}



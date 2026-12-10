import * as fuelService from "./fuel.service.js";
import { generateFuelUnitPdf } from "./fuel.pdf.js";
import { query } from "../../db/pool.js";
import { resolveOrganizationBranding } from "../../utils/pdfBranding.js";

export async function previewFuel(req, res, next) {
  try {
    const { csv_content, file_base64, file_name } = req.body;

    let rawText = csv_content || "";

    // If PDF file uploaded as base64
    if (file_base64) {
      const buf = Buffer.from(file_base64, "base64");
      const isPdf = file_name?.toLowerCase().endsWith(".pdf") || buf.slice(0, 4).toString() === "%PDF";
      if (isPdf) {
        rawText = await fuelService.extractTextFromPdfBuffer(buf);
      } else {
        rawText = buf.toString("utf8");
      }
    }

    if (!rawText || !rawText.trim()) {
      return res.status(400).json({ message: "Please provide a fuel file or paste statement text." });
    }

    const result = await fuelService.parseAndPreviewFuel(rawText, req.organizationId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function importFuel(req, res, next) {
  try {
    const { transactions } = req.body;
    if (!Array.isArray(transactions) || transactions.length === 0) {
      return res.status(400).json({ message: "transactions array is required." });
    }
    const result = await fuelService.importFuelTransactions(transactions, req.organizationId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteFuel(req, res, next) {
  try {
    const { id } = req.params;
    const result = await fuelService.deleteFuelTransaction(id, req.organizationId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listFuel(req, res, next) {
  try {
    const { month, start_date, end_date, truck_id, unit_number, limit } = req.query;
    const result = await fuelService.listFuelTransactions({
      month: month || null,
      startDate: start_date || null,
      endDate: end_date || null,
      truckId: truck_id ? parseInt(truck_id, 10) : null,
      unitNumber: unit_number || null,
      limit: limit ? parseInt(limit, 10) : 2000,
      organizationId: req.organizationId
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function exportFuelUnitPdf(req, res, next) {
  try {
    const { month, start_date, end_date, truck_id, unit_number } = req.query;
    const truckIdInt = truck_id ? parseInt(truck_id, 10) : null;

    let truck = null;
    let targetUnit = unit_number || null;

    if (truckIdInt) {
      const tRes = await query("SELECT id, unit_number, vin, plate, tag_number FROM trucks WHERE id = $1", [truckIdInt]);
      if (tRes.rows.length > 0) {
        truck = tRes.rows[0];
        targetUnit = truck.unit_number;
      }
    } else if (targetUnit) {
      const tRes = await query("SELECT id, unit_number, vin, plate, tag_number FROM trucks WHERE LOWER(unit_number) = LOWER($1)", [targetUnit]);
      if (tRes.rows.length > 0) {
        truck = tRes.rows[0];
      }
    }

    const result = await fuelService.listFuelTransactions({
      month: month || null,
      startDate: start_date || null,
      endDate: end_date || null,
      truckId: truck?.id || null,
      unitNumber: !truck && targetUnit ? targetUnit : null,
      limit: 5000,
      organizationId: req.organizationId
    });

    const unitStr = targetUnit ? `unit_${targetUnit}` : (truck ? `unit_${truck.unit_number}` : "fleet_all_units");
    const dateRangeStr = start_date && end_date ? `${start_date}_to_${end_date}` : (month || "all");
    const filename = `fuel_statement_${unitStr}_${dateRangeStr}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const branding = await resolveOrganizationBranding(req.organizationId);

    generateFuelUnitPdf(res, {
      truck,
      unitNumber: targetUnit,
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


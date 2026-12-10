import * as fuelRatesService from "./fuel-rates.service.js";
import { generateFuelComparisonPdf } from "./fuel-rates.pdf.js";
import { resolveOrganizationBranding } from "../../utils/pdfBranding.js";

// "1,5,9" -> [1, 5, 9]; blank/garbage -> null (no restriction)
function parseStationIds(raw) {
  if (!raw) return null;
  const ids = String(raw).split(",").map(n => parseInt(n, 10)).filter(n => Number.isFinite(n));
  return ids.length > 0 ? ids : null;
}

export async function previewAvaal(req, res, next) {
  try {
    const { file_base64, file_name, raw_text } = req.body;
    let text = raw_text || "";

    if (file_base64) {
      const buf = Buffer.from(file_base64, "base64");
      text = await fuelRatesService.extractTextFromPdfBuffer(buf);
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ message: "Could not read text from AVAAL file." });
    }

    const parsed = await fuelRatesService.parseAvaalFeed(text, file_name || "avaal_feed.pdf");
    res.json(parsed);
  } catch (err) {
    next(err);
  }
}

export async function previewHarnois(req, res, next) {
  try {
    const { file_base64, file_name, raw_text } = req.body;
    let text = raw_text || "";

    if (file_base64) {
      const buf = Buffer.from(file_base64, "base64");
      text = await fuelRatesService.extractTextFromPdfBuffer(buf);
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ message: "Could not read text from Harnois file." });
    }

    const parsed = await fuelRatesService.parseHarnoisFeed(text, file_name || "harnois_notice.pdf");
    res.json(parsed);
  } catch (err) {
    next(err);
  }
}

export async function saveRates(req, res, next) {
  try {
    const { provider, dates, stations, filename } = req.body;
    const result = await fuelRatesService.saveDailyRates({
      provider,
      dates,
      stations,
      filename,
      organizationId: req.organizationId
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getComparison(req, res, next) {
  try {
    const { date, date_from, date_to, fill_volume, hub_only, station_ids } = req.query;
    const result = await fuelRatesService.getDailyFuelComparison({
      date: date || null,
      dateFrom: date_from || null,
      dateTo: date_to || null,
      fillVolume: fill_volume ? parseFloat(fill_volume) : 500,
      hubOnly: hub_only === "true",
      stationIds: parseStationIds(station_ids),
      organizationId: req.organizationId
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function exportPdf(req, res, next) {
  try {
    const { date, date_from, date_to, fill_volume, hub_only, station_ids } = req.query;
    const result = await fuelRatesService.getDailyFuelComparison({
      date: date || null,
      dateFrom: date_from || null,
      dateTo: date_to || null,
      fillVolume: fill_volume ? parseFloat(fill_volume) : 500,
      hubOnly: hub_only === "true",
      stationIds: parseStationIds(station_ids),
      organizationId: req.organizationId
    });

    const period = result.is_range ? `${result.date_from}_to_${result.date_to}` : result.target_date;
    const filename = `ontario_fuel_compare_${period}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const branding = await resolveOrganizationBranding(req.organizationId);

    generateFuelComparisonPdf(res, {
      targetDate: result.target_date,
      dateFrom: result.date_from,
      dateTo: result.date_to,
      isRange: result.is_range,
      daysCount: result.days_count,
      fillVolume: result.fill_volume_litres,
      summary: result.summary,
      rows: result.rows,
      company: branding,
      logoBuffer: branding.logoBuffer
    });
  } catch (err) {
    next(err);
  }
}

export async function listStations(req, res, next) {
  try {
    const stations = await fuelRatesService.listStationMappings();
    res.json(stations);
  } catch (err) {
    next(err);
  }
}

export async function updateStation(req, res, next) {
  try {
    const { id } = req.params;
    const updated = await fuelRatesService.updateStationMapping(id, req.body);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

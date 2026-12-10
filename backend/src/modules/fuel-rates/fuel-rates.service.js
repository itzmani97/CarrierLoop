import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { query } from "../../db/pool.js";

/**
 * Extract clean text line-by-line from a PDF buffer using pdfjs-dist
 */
export async function extractTextFromPdfBuffer(pdfBuffer) {
  const loadingTask = getDocument({
    data: new Uint8Array(pdfBuffer),
    useWorkerFetch: false,
    isEvalSupported: false,
    standardFontDataUrl: undefined
  });

  const pdf = await loadingTask.promise;
  const allLines = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items = content.items || [];

    const lineBuckets = [];
    for (const item of items) {
      if (!item.str || !item.str.trim()) continue;
      const yCoord = item.transform[5];
      let bucket = lineBuckets.find(b => Math.abs(b.y - yCoord) <= 5);
      if (!bucket) {
        bucket = { y: yCoord, items: [] };
        lineBuckets.push(bucket);
      }
      bucket.items.push({
        x: item.transform[4],
        text: item.str.trim()
      });
    }

    lineBuckets.sort((a, b) => b.y - a.y);
    for (const bucket of lineBuckets) {
      bucket.items.sort((a, b) => a.x - b.x);
      const lineText = bucket.items.map(i => i.text).join(" ").trim();
      if (lineText) {
        allLines.push(lineText);
      }
    }
    page.cleanup();
  }

  await pdf.destroy();
  return allLines.join("\n");
}

function parseDateToIso(str) {
  if (!str) return null;
  const s = String(str).trim();
  const m1 = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m1) {
    return `${m1[1]}-${m1[2].padStart(2, '0')}-${m1[3].padStart(2, '0')}`;
  }
  const m2 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m2) {
    return `${m2[3]}-${m2[1].padStart(2, '0')}-${m2[2].padStart(2, '0')}`;
  }
  return null;
}

function generateDateSequence(startDateStr, endDateStr) {
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  const dates = [];
  const curr = new Date(start);
  while (curr <= end) {
    dates.push(curr.toISOString().slice(0, 10));
    curr.setDate(curr.getDate() + 1);
  }
  return dates.length > 0 ? dates : [startDateStr];
}

/**
 * Parse AVAAL Blue PDF Feed
 */
export async function parseAvaalFeed(rawText, filename = "avaal_price_feed.pdf") {
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // 1. Detect Effective Date / Range
  let startDate = null;
  let endDate = null;

  for (const line of lines) {
    const rangeMatch = line.match(/Effective Date\s+(\d{1,2}\/\d{1,2}\/\d{4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/i);
    if (rangeMatch) {
      startDate = parseDateToIso(rangeMatch[1]);
      endDate = parseDateToIso(rangeMatch[2]);
      break;
    }
    const singleMatch = line.match(/Effective Date\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
    if (singleMatch) {
      startDate = parseDateToIso(singleMatch[1]);
      endDate = startDate;
      break;
    }
  }

  if (!startDate) {
    // Fallback: look for MM/DD/YYYY in the header
    for (const line of lines.slice(0, 5)) {
      const dMatch = line.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      if (dMatch) {
        startDate = parseDateToIso(dMatch[1]);
        endDate = startDate;
        break;
      }
    }
  }

  if (!startDate) {
    startDate = new Date().toISOString().slice(0, 10);
    endDate = startDate;
  }

  const activeDates = generateDateSequence(startDate, endDate);

  // 2. Query station mappings to link canonical IDs
  const mappingsRes = await query("SELECT id, avaal_site_id, canonical_name, city, is_fleet_hub FROM fuel_station_mappings");
  const avaalMap = new Map();
  mappingsRes.rows.forEach(m => {
    if (m.avaal_site_id) {
      avaalMap.set(String(m.avaal_site_id).trim(), m);
    }
  });

  const parsedStations = [];

  for (const line of lines) {
    // Pattern: 58425 ESSO HAMILTON ON DSL EFF LS $ 199.60 $ 25.95 $ - $ 225.55
    const rowMatch = line.match(/^(\d{5})\s+(ESSO\s+.*?)\s+([A-Z]{2})\s+(DSL\s+EFF\s+LS|DIESEL\s+LS)\s+\$?\s*([\d\.]+)\s+\$?\s*([\d\.]+)\s+\$?\s*([\d\.\-]+)\s+\$?\s*([\d\.]+)/i);
    if (rowMatch) {
      const siteId = rowMatch[1];
      const siteName = rowMatch[2].trim();
      const prov = rowMatch[3].toUpperCase();
      const product = rowMatch[4].trim().toUpperCase();
      const baseCents = parseFloat(rowMatch[5]) || 0;
      const gstCents = parseFloat(rowMatch[6]) || 0;
      const grossCents = parseFloat(rowMatch[8]) || 0;

      // Filter to Ontario stations
      if (prov === "ON") {
        const mapping = avaalMap.get(siteId);
        const grossPerLitre = Math.round((grossCents / 100) * 10000) / 10000;
        const basePerLitre = Math.round((baseCents / 100) * 10000) / 10000;
        const gstPerLitre = Math.round((gstCents / 100) * 10000) / 10000;

        parsedStations.push({
          site_id: siteId,
          site_name: siteName,
          province: prov,
          product: product,
          base_price: basePerLitre,
          prov_tax: 0.0900,
          gst_hst: gstPerLitre,
          gross_price_per_litre: grossPerLitre,
          station_mapping_id: mapping ? mapping.id : null,
          canonical_name: mapping ? mapping.canonical_name : siteName,
          city: mapping ? mapping.city : siteName.replace(/^ESSO\s+/i, ""),
          is_fleet_hub: mapping ? mapping.is_fleet_hub : false
        });
      }
    }
  }

  return {
    provider: "AVAAL",
    start_date: startDate,
    end_date: endDate,
    dates: activeDates,
    filename: filename,
    ontario_stations_count: parsedStations.length,
    stations: parsedStations
  };
}

/**
 * Parse Harnois ("Hermis") Énergies PDF Price Change Notice
 */
export async function parseHarnoisFeed(rawText, filename = "harnois_price_notice.pdf") {
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // 1. Detect Effective Date
  let effectiveDate = null;
  for (const line of lines) {
    const effMatch = line.match(/effective\s+(\d{4}-\d{2}-\d{2})/i);
    if (effMatch) {
      effectiveDate = effMatch[1];
      break;
    }
  }

  if (!effectiveDate) {
    // Look for "Saint-Thomas, October 26, 2026"
    for (const line of lines.slice(0, 15)) {
      const dateMatch = line.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
      if (dateMatch) {
        const months = { january: "01", february: "02", march: "03", april: "04", may: "05", june: "06", july: "07", august: "08", september: "09", october: "10", november: "11", december: "12" };
        const m = months[dateMatch[1].toLowerCase()];
        if (m) {
          effectiveDate = `${dateMatch[3]}-${m}-${dateMatch[2].padStart(2, '0')}`;
          break;
        }
      }
    }
  }

  if (!effectiveDate) {
    effectiveDate = new Date().toISOString().slice(0, 10);
  }

  // 2. Query station mappings to link canonical IDs
  const mappingsRes = await query("SELECT id, harnois_site_code, canonical_name, city, is_fleet_hub FROM fuel_station_mappings");
  const harnoisMap = new Map();
  mappingsRes.rows.forEach(m => {
    if (m.harnois_site_code) {
      harnoisMap.set(String(m.harnois_site_code).trim().toUpperCase(), m);
    }
  });

  const parsedStations = [];
  let inOntario = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line === "Ontario" || line.startsWith("Ontario Sites")) {
      inOntario = true;
      continue;
    }

    if (inOntario && (line === "Quebec" || line === "Saskatchewan" || line === "Alberta" || line === "British Columbia" || line === "Manitoba" || line === "Nova Scotia")) {
      inOntario = false;
      break;
    }

    if (!inOntario) continue;

    // Pattern: HAMILTON02 Low Sulphur Diesel 2.0370 1.9910 .0900 2.0810 2.3515
    // or: CLEARWATER01 Low Sulphur Diesel -.0600 -.0600 -.0600 -.0630
    const rowMatch = line.match(/^([A-Z0-9_]{4,15})\s+(Low Sulphur Diesel|DIESEL LS|Diesel exhaust fluid)\s+(-?[\d\.]+)\s+(-?[\d\.]+)\s+(?:(-?[\d\.]+)\s+)?(-?[\d\.]+)\s+(-?[\d\.]+)/i);
    if (rowMatch) {
      const siteCode = rowMatch[1].toUpperCase();
      const product = rowMatch[2].trim();
      const newPrice = parseFloat(rowMatch[4]) || 0;
      const provTax = rowMatch[5] !== undefined ? (parseFloat(rowMatch[5]) || 0.0900) : 0.0900;
      const totalBeforeTax = parseFloat(rowMatch[6]) || (newPrice + provTax);
      const totalAfterTax = parseFloat(rowMatch[7]) || (totalBeforeTax * 1.13);

      // Only track diesel for fleet comparison
      if (product.toLowerCase().includes("diesel")) {
        const mapping = harnoisMap.get(siteCode);

        parsedStations.push({
          site_id: siteCode,
          site_name: mapping ? mapping.canonical_name : `Esso ${siteCode}`,
          province: "ON",
          product: "Low Sulphur Diesel",
          base_price: newPrice,
          prov_tax: provTax,
          gst_hst: Math.round((totalAfterTax - totalBeforeTax) * 10000) / 10000,
          gross_price_per_litre: Math.round(totalAfterTax * 10000) / 10000,
          station_mapping_id: mapping ? mapping.id : null,
          canonical_name: mapping ? mapping.canonical_name : siteCode,
          city: mapping ? mapping.city : "Ontario",
          is_fleet_hub: mapping ? mapping.is_fleet_hub : false
        });
      }
    }
  }

  return {
    provider: "HARNOIS",
    effective_date: effectiveDate,
    dates: [effectiveDate],
    filename: filename,
    ontario_stations_count: parsedStations.length,
    stations: parsedStations
  };
}

/**
 * Save parsed rates into database with date expansion
 */
export async function saveDailyRates({ provider, dates, stations, filename, organizationId = null }) {
  if (!Array.isArray(dates) || dates.length === 0 || !Array.isArray(stations) || stations.length === 0) {
    throw new Error("Invalid payload: dates and stations arrays are required.");
  }

  let insertedCount = 0;

  for (const dateStr of dates) {
    for (const s of stations) {
      await query(`
        INSERT INTO fuel_daily_rates (
          rate_date, provider, station_mapping_id, site_id, site_name,
          province, product, base_price, prov_tax, gst_hst,
          gross_price_per_litre, source_filename, organization_id
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11, $12, COALESCE($13, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID)
        )
        ON CONFLICT (rate_date, provider, site_id, product)
        DO UPDATE SET
          station_mapping_id = EXCLUDED.station_mapping_id,
          site_name = EXCLUDED.site_name,
          base_price = EXCLUDED.base_price,
          prov_tax = EXCLUDED.prov_tax,
          gst_hst = EXCLUDED.gst_hst,
          gross_price_per_litre = EXCLUDED.gross_price_per_litre,
          source_filename = EXCLUDED.source_filename,
          created_at = CURRENT_TIMESTAMP
      `, [
        dateStr,
        provider,
        s.station_mapping_id || null,
        s.site_id,
        s.site_name,
        s.province || "ON",
        s.product || "DSL EFF LS",
        s.base_price,
        s.prov_tax || 0.0900,
        s.gst_hst || 0,
        s.gross_price_per_litre,
        filename || null,
        organizationId
      ]);
      insertedCount++;
    }
  }

  return { success: true, insertedCount, datesCount: dates.length };
}

const MAX_RANGE_DAYS = 62;

/**
 * Get day-wise fuel comparison for Ontario stations.
 * Pass `date` for a single day, or `dateFrom` + `dateTo` for a date range.
 * Prices carry forward: each day shows the latest rate published on or before it.
 */
export async function getDailyFuelComparison({
  date = null,
  dateFrom = null,
  dateTo = null,
  fillVolume = 500,
  hubOnly = false,
  stationIds = null,
  organizationId = null
}) {
  const latestRes = await query(`
      SELECT MAX(rate_date)::text as latest_date 
      FROM fuel_daily_rates
    `);
  const latestDate = latestRes.rows[0]?.latest_date || new Date().toISOString().slice(0, 10);

  // Resolve the day window
  const isRange = Boolean(dateFrom && dateTo && dateFrom !== dateTo);
  let start;
  let end;

  if (isRange) {
    start = dateFrom;
    // Rates beyond the last published feed would just repeat the final day
    end = dateTo > latestDate ? latestDate : dateTo;
    if (start > end) start = end;
    const spanDays = Math.round(
      (new Date(end + "T00:00:00Z").getTime() - new Date(start + "T00:00:00Z").getTime()) / 86400000
    ) + 1;
    if (spanDays > MAX_RANGE_DAYS) {
      const earliest = new Date(end + "T00:00:00Z");
      earliest.setUTCDate(earliest.getUTCDate() - (MAX_RANGE_DAYS - 1));
      start = earliest.toISOString().slice(0, 10);
    }
  } else {
    end = date || dateTo || dateFrom || latestDate;
    start = end;
  }

  const targetDate = end;
  const dayList = generateDateSequence(start, end); // ascending

  // Fetch all Ontario canonical stations
  let mappingSql = `SELECT id, canonical_name, city, province, avaal_site_id, harnois_site_code, address, is_fleet_hub FROM fuel_station_mappings WHERE province = 'ON'`;
  if (hubOnly) {
    mappingSql += ` AND is_fleet_hub = true`;
  }
  mappingSql += ` ORDER BY is_fleet_hub DESC, city ASC, canonical_name ASC`;
  const mappingsRes = await query(mappingSql);
  let stations = mappingsRes.rows;

  // Restrict to an explicit station set (used by exports so a filtered view
  // produces a report of exactly the rows on screen)
  if (Array.isArray(stationIds) && stationIds.length > 0) {
    const wanted = new Set(stationIds.map(Number));
    stations = stations.filter(s => wanted.has(Number(s.id)));
  }

  // Load every published rate up to the end of the window, grouped per station
  const loadRateSeries = async (provider) => {
    const res = await query(`
      SELECT station_mapping_id, site_id, site_name, rate_date::text as rate_date,
        base_price, prov_tax, gst_hst, gross_price_per_litre
      FROM fuel_daily_rates
      WHERE provider = $1 AND province = 'ON' AND rate_date <= $2 AND station_mapping_id IS NOT NULL
      ORDER BY station_mapping_id ASC, rate_date ASC
    `, [provider, end]);

    const byStation = new Map();
    res.rows.forEach(r => {
      const arr = byStation.get(r.station_mapping_id) || [];
      arr.push(r);
      byStation.set(r.station_mapping_id, arr);
    });
    return byStation;
  };

  // Latest rate published on or before the given day
  const rateOn = (byStation, stationId, day) => {
    const arr = byStation.get(stationId);
    if (!arr) return null;
    let match = null;
    for (const r of arr) {
      if (r.rate_date <= day) match = r;
      else break;
    }
    return match;
  };

  const avaalSeries = await loadRateSeries("AVAAL");
  const harnoisSeries = await loadRateSeries("HARNOIS");

  const vol = Number(fillVolume) > 0 ? Number(fillVolume) : 500;
  const comparisonRows = [];
  let avaalCheaperCount = 0;
  // Newest day first so the table reads top-down from the latest feed
  const orderedDays = [...dayList].reverse();
  let harnoisCheaperCount = 0;
  let equalCount = 0;
  let totalDiffCents = 0;
  let diffCount = 0;
  let maxSavingsStation = null;
  let maxSavingsDollars = 0;

  for (const day of orderedDays) {
    const avaalMap = new Map();
    const harnoisMap = new Map();
    stations.forEach(st => {
      const av = rateOn(avaalSeries, st.id, day);
      const hn = rateOn(harnoisSeries, st.id, day);
      if (av) avaalMap.set(st.id, av);
      if (hn) harnoisMap.set(st.id, hn);
    });

    for (const st of stations) {
    const avaal = avaalMap.get(st.id);
    const harnois = harnoisMap.get(st.id);

    const avaalGross = avaal ? parseFloat(avaal.gross_price_per_litre) : null;
    const harnoisGross = harnois ? parseFloat(harnois.gross_price_per_litre) : null;

    let diffPerLitre = null;
    let diffCents = null;
    let winner = "NONE";
    let fillSavings = 0;

    if (avaalGross !== null && harnoisGross !== null) {
      diffPerLitre = Math.round((avaalGross - harnoisGross) * 10000) / 10000;
      diffCents = Math.round(diffPerLitre * 100 * 100) / 100; // e.g. -8.4 cents (AVAAL cheaper)

      if (Math.abs(diffCents) < 0.05) {
        winner = "EQUAL";
        equalCount++;
      } else if (diffCents < 0) {
        winner = "AVAAL";
        avaalCheaperCount++;
        fillSavings = Math.round(Math.abs(diffPerLitre) * vol * 100) / 100;
      } else {
        winner = "HARNOIS";
        harnoisCheaperCount++;
        fillSavings = Math.round(diffPerLitre * vol * 100) / 100;
      }

      totalDiffCents += Math.abs(diffCents);
      diffCount++;

      if (fillSavings > maxSavingsDollars) {
        maxSavingsDollars = fillSavings;
        maxSavingsStation = {
          rate_date: day,
          canonical_name: st.canonical_name,
          city: st.city,
          winner: winner,
          savings: fillSavings,
          diff_cents: Math.abs(diffCents)
        };
      }
    }

    comparisonRows.push({
      station_id: st.id,
      rate_date: day,
      canonical_name: st.canonical_name,
      city: st.city,
      address: st.address,
      is_fleet_hub: st.is_fleet_hub,
      avaal_site_id: st.avaal_site_id,
      harnois_site_code: st.harnois_site_code,
      avaal_gross: avaalGross,
      avaal_date: avaal ? avaal.rate_date : null,
      harnois_gross: harnoisGross,
      harnois_date: harnois ? harnois.rate_date : null,
      diff_cents: diffCents,
      winner: winner,
      fill_savings: fillSavings
    });
    }
  }

  // Also query available dates list for user date dropdown
  const datesRes = await query(`
    SELECT DISTINCT rate_date::text as date_str 
    FROM fuel_daily_rates 
    ORDER BY date_str DESC 
    LIMIT 30
  `);
  const availableDates = datesRes.rows.map(r => r.date_str);

  return {
    target_date: targetDate,
    date_from: start,
    date_to: end,
    is_range: isRange,
    days_count: dayList.length,
    days: orderedDays,
    fill_volume_litres: vol,
    available_dates: availableDates,
    summary: {
      total_stations: stations.length,
      matched_stations: diffCount,
      avaal_cheaper_count: avaalCheaperCount,
      harnois_cheaper_count: harnoisCheaperCount,
      equal_count: equalCount,
      avg_diff_cents: diffCount > 0 ? Math.round((totalDiffCents / diffCount) * 100) / 100 : 0,
      max_savings_station: maxSavingsStation
    },
    rows: comparisonRows
  };
}

/**
 * Manage Station Mappings
 */
export async function listStationMappings() {
  const res = await query(`
    SELECT * FROM fuel_station_mappings 
    ORDER BY is_fleet_hub DESC, city ASC, canonical_name ASC
  `);
  return res.rows;
}

export async function updateStationMapping(id, data) {
  const { canonical_name, city, avaal_site_id, harnois_site_code, address, is_fleet_hub } = data;
  const res = await query(`
    UPDATE fuel_station_mappings
    SET canonical_name = COALESCE($1, canonical_name),
        city = COALESCE($2, city),
        avaal_site_id = $3,
        harnois_site_code = $4,
        address = COALESCE($5, address),
        is_fleet_hub = COALESCE($6, is_fleet_hub),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = $7
    RETURNING *
  `, [canonical_name, city, avaal_site_id || null, harnois_site_code || null, address, is_fleet_hub, id]);
  return res.rows[0];
}

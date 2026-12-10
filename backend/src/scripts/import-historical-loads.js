import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { query, pool } from "../db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..", "..");
const reportDir = path.join(projectRoot, "import-reports");
const DEFAULT_CUTOFF = "2026-03-03";
const DEFAULT_CURRENCY = "USD";
const DEFAULT_RATE = 0;
const DEFAULT_MILES = 0;
const DEFAULT_PICKUP_START_HOUR = 8;
const DEFAULT_DELIVERY_START_HOUR = 8;
const DEFAULT_DELIVERY_END_HOUR = 14;
const DEFAULT_UNKNOWN_BROKER = "Unknown";

const stageMap = new Map([
  ["booked", "Booked"],
  ["confirmed", "Booked"],
  ["going to pickup", "Going to pickup"],
  ["at pickup", "at pickup"],
  ["manifest pending", "Manifest pending"],
  ["entry pending", "Entry pending"],
  ["in yard", "in yard"],
  ["going to delivery", "Going to delivery"],
  ["at delivery", "At Delivery"],
  ["delivered", "Delivered"],
  ["invoiced", "invoiced"],
  ["cancelled", "Cancelled"],
  ["canceled", "Cancelled"],
  ["cancel", "Cancelled"],
  ["assigned", "Going to pickup"],
  ["dispatched", "Going to pickup"],
  ["picked up", "Manifest pending"],
  ["in transit", "Going to delivery"],
  ["custom cleared", "Going to delivery"],
  ["at border", "Entry pending"],
  ["paid", "invoiced"],
  ["on hold", "Manifest pending"]
]);

function printUsage() {
  console.log(`Usage:
  node src/scripts/import-historical-loads.js --csv "C:\\path\\loads.csv" [--cutoff 2026-03-03] [--no-cutoff] [--commit]

Behavior:
  - Dry run by default
  - Imports only rows with Date before cutoff
  - Skips rows on/after cutoff
  - Skips rows missing fields required by the current loads schema
  - Writes a JSON report to backend/import-reports
`);
}

function parseArgs(argv) {
  const args = {
    csvPath: "",
    cutoff: DEFAULT_CUTOFF,
    commit: false,
    noCutoff: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--csv") {
      args.csvPath = argv[index + 1] || "";
      index += 1;
      continue;
    }
    if (value === "--cutoff") {
      args.cutoff = argv[index + 1] || DEFAULT_CUTOFF;
      index += 1;
      continue;
    }
    if (value === "--no-cutoff") {
      args.noCutoff = true;
      args.cutoff = "9999-12-31";
      continue;
    }
    if (value === "--commit") {
      args.commit = true;
      continue;
    }
    if (value === "--help" || value === "-h") {
      printUsage();
      process.exit(0);
    }
  }

  if (!args.csvPath) {
    throw new Error("Missing required --csv argument");
  }
  if (!args.noCutoff && !/^\d{4}-\d{2}-\d{2}$/.test(args.cutoff)) {
    throw new Error("Cutoff must be in YYYY-MM-DD format");
  }

  return args;
}

function parseCsv(text) {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(current);
      current = "";
      if (row.some((cell) => cell !== "")) {
        rows.push(row);
      }
      row = [];
      continue;
    }

    current += char;
  }

  if (current !== "" || row.length > 0) {
    row.push(current);
    if (row.some((cell) => cell !== "")) {
      rows.push(row);
    }
  }

  if (rows.length === 0) {
    return [];
  }

  const [headers, ...dataRows] = rows;
  return dataRows.map((dataRow) => {
    const record = {};
    headers.forEach((header, index) => {
      record[header] = dataRow[index] ?? "";
    });
    return record;
  });
}

function cleanText(value) {
  if (value == null) return null;
  const normalized = String(value).replace(/\s+/g, " ").trim();
  return normalized === "" ? null : normalized;
}

function normalizeLocation(value) {
  const cleaned = cleanText(value);
  if (!cleaned) return null;
  return cleaned.replace(/\s*,\s*/g, ", ");
}

function normalizeStage(value) {
  const cleaned = cleanText(value);
  if (!cleaned) return null;
  return stageMap.get(cleaned.toLowerCase()) || null;
}

function parseDateOnly(value) {
  const cleaned = cleanText(value);
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

function parseTimeParts(value) {
  const cleaned = cleanText(value);
  if (!cleaned) return null;

  const normalized = cleaned
    .toLowerCase()
    .replace(/\./g, ":")
    .replace(/\s+/g, " ")
    .replace(/\s*:\s*/g, ":")
    .trim();

  const match = normalized.match(/^(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?\s*(am|pm)?$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const meridiem = match[4] || null;

  if (minutes > 59 || seconds > 59 || hours > 24) return null;

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === "am") {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
  } else if (hours === 24 && (minutes !== 0 || seconds !== 0)) {
    return null;
  } else if (hours === 24) {
    hours = 0;
  }

  return {
    hours,
    minutes,
    seconds
  };
}

function isoFromDateParts(date, hours, minutes = 0, seconds = 0) {
  const utc = new Date(Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
    hours,
    minutes,
    seconds
  ));
  return utc.toISOString();
}

function combineDateTime(dateValue, timeValue) {
  const date = parseDateOnly(dateValue);
  const time = parseTimeParts(timeValue);
  if (!date || !time) return null;
  return isoFromDateParts(date, time.hours, time.minutes, time.seconds);
}

function addDays(date, days) {
  const utc = new Date(Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
    0,
    0,
    0
  ));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function compareDateOnly(left, right) {
  if (!left || !right) return null;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function getVal(row, keys, fallback = null) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") {
      return String(row[k]).trim();
    }
  }
  return fallback;
}

function buildCandidate(rawRow, rowNumber) {
  const pickupDateVal = getVal(rawRow, ["Date", "Pickup Date", "Order Date"]);
  const deliveryDateVal = getVal(rawRow, ["Delivery Date"]);
  const pickupStartVal = getVal(rawRow, ["Pickup start", "Pickup Time", "Pickup Start Time"]);
  const pickupEndVal = getVal(rawRow, ["pickup till", "Pickup End Time"]);
  const deliveryStartVal = getVal(rawRow, ["Appt time", "Delivery Time", "Delivery Start Time", "Appt Time"]);
  const deliveryEndVal = getVal(rawRow, ["appt till", "Delivery End Time"]);
  
  const pickupDate = parseDateOnly(pickupDateVal);
  const rawDeliveryDate = parseDateOnly(deliveryDateVal);
  
  const pickupTimeProvided = Boolean(parseTimeParts(pickupStartVal));
  const deliveryApptProvided = Boolean(parseTimeParts(deliveryStartVal));
  
  const pickupDateTime = combineDateTime(pickupDateVal, pickupStartVal) || (pickupDate ? isoFromDateParts(pickupDate, DEFAULT_PICKUP_START_HOUR) : null);
  const pickupWindowEnd = combineDateTime(pickupDateVal, pickupEndVal);
  
  const fallbackDeliveryDate = pickupDate ? addDays(pickupDate, 1) : null;
  const deliveryDate = rawDeliveryDate && deliveryApptProvided ? rawDeliveryDate : fallbackDeliveryDate;
  
  const deliveryDateTime = rawDeliveryDate && deliveryApptProvided
    ? combineDateTime(deliveryDateVal, deliveryStartVal)
    : (deliveryDate ? isoFromDateParts(deliveryDate, DEFAULT_DELIVERY_START_HOUR) : null);
  const deliveryWindowEnd = rawDeliveryDate && deliveryApptProvided
    ? combineDateTime(deliveryDateVal, deliveryEndVal)
    : (deliveryDate ? isoFromDateParts(deliveryDate, DEFAULT_DELIVERY_END_HOUR) : null);
    
  const statusVal = getVal(rawRow, ["Status", "Load Status", "Stage"]);
  const stage = normalizeStage(statusVal);

  let pickupCity = normalizeLocation(getVal(rawRow, ["Pickup address", "Pickup Address"]));
  if (!pickupCity) {
    const city = getVal(rawRow, ["Pickup City"]);
    const state = getVal(rawRow, ["Pickup State"]);
    if (city && state) {
      pickupCity = normalizeLocation(`${city}, ${state}`);
    } else if (city) {
      pickupCity = normalizeLocation(city);
    }
  }

  let deliveryCity = normalizeLocation(getVal(rawRow, ["Delivery address", "Delivery Address"]));
  if (!deliveryCity) {
    const city = getVal(rawRow, ["Delivery City"]);
    const state = getVal(rawRow, ["Delivery State"]);
    if (city && state) {
      deliveryCity = normalizeLocation(`${city}, ${state}`);
    } else if (city) {
      deliveryCity = normalizeLocation(city);
    }
  }

  const rateValStr = getVal(rawRow, ["Total Amount", "Offered Amount", "Rate", "Amount"]);
  let rate = DEFAULT_RATE;
  if (rateValStr) {
    const parsedRate = parseFloat(rateValStr.replace(/[^0-9.]/g, ""));
    if (!isNaN(parsedRate)) rate = parsedRate;
  }

  let currency = (getVal(rawRow, ["Currency", "currency"]) || DEFAULT_CURRENCY).toUpperCase();
  if (currency !== "USD" && currency !== "CAD") {
    currency = DEFAULT_CURRENCY;
  }

  const milesValStr = getVal(rawRow, ["Miles", "miles", "Distance"]);
  let miles = DEFAULT_MILES;
  if (milesValStr) {
    const parsedMiles = parseFloat(milesValStr.replace(/[^0-9.]/g, ""));
    if (!isNaN(parsedMiles)) miles = parsedMiles;
  }

  return {
    row_number: rowNumber,
    raw: rawRow,
    load_id: cleanText(getVal(rawRow, ["Customer Order#", "Load No", "Load#", "Load ID", "CustomerOrder#"]) || getVal(rawRow, ["Order#", "order", "Order No", "Internal#"])),
    internal_load_number: cleanText(getVal(rawRow, ["Order#", "order", "Order No", "Internal#"])),
    broker_name: cleanText(getVal(rawRow, ["Customer Name", "Brokers", "Broker Name", "Customer"])) || DEFAULT_UNKNOWN_BROKER,
    pickup_city: pickupCity,
    pickup_date: pickupDate,
    pickup_datetime: pickupDateTime,
    pickup_window_end: pickupWindowEnd,
    delivery_city: deliveryCity,
    delivery_date: deliveryDate,
    used_pickup_start_fallback: pickupDate ? !pickupTimeProvided : false,
    used_delivery_fallback: deliveryDate ? !(rawDeliveryDate && deliveryApptProvided) : false,
    delivery_datetime: deliveryDateTime,
    delivery_window_end: deliveryWindowEnd,
    stage,
    rate,
    currency,
    miles,
    source_driver_name: cleanText(getVal(rawRow, ["Driver", "Driver Name"])),
    source_trailer_number: cleanText(getVal(rawRow, ["Trailer", "Trailer Number"]))
  };
}

function classifyCandidate(candidate, cutoff) {
  if (!candidate.pickup_date) {
    return {
      decision: "skipped_invalid_date",
      reason: "Missing or invalid Date"
    };
  }

  if (compareDateOnly(candidate.pickup_date, cutoff) >= 0) {
    return {
      decision: "skipped_cutoff",
      reason: `Pickup Date ${candidate.pickup_date} is on or after cutoff ${cutoff}`
    };
  }

  if (!candidate.load_id) {
    return {
      decision: "skipped_missing_required",
      reason: "Missing Load No"
    };
  }

  if (!candidate.pickup_city) {
    return {
      decision: "skipped_missing_required",
      reason: "Missing Pickup address"
    };
  }

  if (!candidate.delivery_city) {
    return {
      decision: "skipped_missing_required",
      reason: "Missing Delivery address"
    };
  }

  if (!candidate.pickup_datetime) {
    return {
      decision: "skipped_missing_required",
      reason: "Missing or invalid Pickup start"
    };
  }

  if (!candidate.delivery_datetime) {
    return {
      decision: "skipped_missing_required",
      reason: "Missing or invalid Delivery Date/Appt time"
    };
  }

  if (!candidate.stage) {
    return {
      decision: "skipped_unknown_stage",
      reason: "Status could not be mapped to a valid stage"
    };
  }

  return {
    decision: "eligible",
    reason: "Ready for import"
  };
}

async function fetchExistingLoadIds() {
  const result = await query("SELECT load_id FROM loads");
  return new Set(
    result.rows
      .map((row) => cleanText(row.load_id))
      .filter(Boolean)
      .map((value) => value.toLowerCase())
  );
}

function toInsertPayload(candidate) {
  return {
    load_id: candidate.load_id,
    internal_load_number: candidate.internal_load_number,
    broker_name: candidate.broker_name,
    pickup_city: candidate.pickup_city,
    pickup_datetime: candidate.pickup_datetime,
    pickup_window_end: candidate.pickup_window_end,
    delivery_city: candidate.delivery_city,
    delivery_datetime: candidate.delivery_datetime,
    delivery_window_end: candidate.delivery_window_end,
    rate: candidate.rate,
    currency: candidate.currency,
    miles: candidate.miles,
    stage: candidate.stage
  };
}

async function insertLoad(payload) {
  await query(
    `INSERT INTO loads (
      load_id,
      internal_load_number,
      broker_name,
      pickup_city,
      pickup_datetime,
      pickup_window_end,
      delivery_city,
      delivery_datetime,
      delivery_window_end,
      rate,
      currency,
      miles,
      stage
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13
    )`,
    [
      payload.load_id,
      payload.internal_load_number,
      payload.broker_name,
      payload.pickup_city,
      payload.pickup_datetime,
      payload.pickup_window_end,
      payload.delivery_city,
      payload.delivery_datetime,
      payload.delivery_window_end,
      payload.rate,
      payload.currency,
      payload.miles,
      payload.stage
    ]
  );
}

async function writeReport(report) {
  await fs.mkdir(reportDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const reportPath = path.join(reportDir, `historical-load-import-${stamp}.json`);
  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return reportPath;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const csvText = await fs.readFile(args.csvPath, "utf8");
  const rows = parseCsv(csvText);
  const existingLoadIds = await fetchExistingLoadIds();

  const summary = {
    mode: args.commit ? "commit" : "dry-run",
    csv_path: args.csvPath,
    cutoff: args.cutoff,
    total_rows: rows.length,
    eligible_rows: 0,
    importable_rows: 0,
    imported_rows: 0,
    skipped_cutoff: 0,
    skipped_invalid_date: 0,
    skipped_missing_required: 0,
    skipped_unknown_stage: 0,
    skipped_existing_load_id: 0,
    skipped_duplicate_load_id_in_csv: 0,
    used_pickup_start_fallback: 0,
    used_delivery_fallback: 0,
    used_unknown_broker_fallback: 0
  };

  const decisions = [];
  const importable = [];
  const seenImportLoadIds = new Set();

  for (let index = 0; index < rows.length; index += 1) {
    const candidate = buildCandidate(rows[index], index + 2);
    const classification = classifyCandidate(candidate, args.cutoff);

    if (classification.decision !== "eligible") {
      summary[classification.decision] += 1;
      decisions.push({
        row_number: candidate.row_number,
        decision: classification.decision,
        reason: classification.reason,
        load_id: candidate.load_id,
        internal_load_number: candidate.internal_load_number,
        pickup_date: candidate.pickup_date,
        delivery_date: candidate.delivery_date
      });
      continue;
    }

    summary.eligible_rows += 1;

    const normalizedLoadId = candidate.load_id.toLowerCase();
    if (existingLoadIds.has(normalizedLoadId)) {
      summary.skipped_existing_load_id += 1;
      decisions.push({
        row_number: candidate.row_number,
        decision: "skipped_existing_load_id",
        reason: `Load No ${candidate.load_id} already exists in loads`,
        load_id: candidate.load_id,
        internal_load_number: candidate.internal_load_number,
        pickup_date: candidate.pickup_date,
        delivery_date: candidate.delivery_date
      });
      continue;
    }

    if (seenImportLoadIds.has(normalizedLoadId)) {
      summary.skipped_duplicate_load_id_in_csv += 1;
      decisions.push({
        row_number: candidate.row_number,
        decision: "skipped_duplicate_load_id_in_csv",
        reason: `Load No ${candidate.load_id} appears multiple times in the CSV before cutoff`,
        load_id: candidate.load_id,
        internal_load_number: candidate.internal_load_number,
        pickup_date: candidate.pickup_date,
        delivery_date: candidate.delivery_date
      });
      continue;
    }

    seenImportLoadIds.add(normalizedLoadId);

    if (candidate.used_pickup_start_fallback) summary.used_pickup_start_fallback += 1;
    if (candidate.used_delivery_fallback) summary.used_delivery_fallback += 1;
    if (candidate.broker_name === DEFAULT_UNKNOWN_BROKER) summary.used_unknown_broker_fallback += 1;

    importable.push(toInsertPayload(candidate));
    decisions.push({
      row_number: candidate.row_number,
      decision: "importable",
      reason: "Eligible historical load before cutoff",
      load_id: candidate.load_id,
      internal_load_number: candidate.internal_load_number,
      pickup_date: candidate.pickup_date,
      delivery_date: candidate.delivery_date
    });
  }

  summary.importable_rows = importable.length;

  if (args.commit) {
    await query("BEGIN");
    try {
      for (const payload of importable) {
        await insertLoad(payload);
      }
      await query("COMMIT");
      summary.imported_rows = importable.length;
    } catch (error) {
      await query("ROLLBACK");
      throw error;
    }
  }

  const report = {
    summary,
    importable_rows: importable,
    decisions
  };

  const reportPath = await writeReport(report);
  console.log(JSON.stringify({ ...summary, report_path: reportPath }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end().catch(() => {});
  });

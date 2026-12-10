import fs from "fs";
import path from "path";
import readline from "readline";
import { query } from "../db/pool.js";

const csvPath = process.argv[2];

if (!csvPath) {
  // eslint-disable-next-line no-console
  console.error("Usage: node src/scripts/import-invoices.js <csv-path>");
  process.exit(1);
}

function parseCsvLine(line) {
  const values = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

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
      values.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current);
  return values.map((value) => value.trim());
}

function toNumberOrNull(value) {
  if (!value) return null;
  const normalized = String(value).replace(/[$,]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeSubmissionTarget(submittedToName) {
  if (!submittedToName) return null;
  return submittedToName.trim().toUpperCase() === "IPS" ? "factoring" : "broker";
}

async function run() {
  const resolvedPath = path.resolve(csvPath);
  await query(`
    CREATE TABLE IF NOT EXISTS invoices (
      id SERIAL PRIMARY KEY,
      internal_load_number TEXT NOT NULL UNIQUE,
      broker_name TEXT,
      amount_usd NUMERIC(12, 2),
      amount_cad NUMERIC(12, 2),
      submitted_to_name TEXT,
      submission_target TEXT,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual'");
  await query("ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_submission_target_check");
  await query(`
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_submission_target_check
      CHECK (submission_target IS NULL OR submission_target IN ('broker', 'factoring'))
  `);
  const stream = fs.createReadStream(resolvedPath, { encoding: "utf8" });
  const reader = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let lineIndex = 0;
  let imported = 0;

  for await (const rawLine of reader) {
    lineIndex += 1;
    if (lineIndex === 1) continue;

    const line = rawLine.replace(/^\uFEFF/, "").trimEnd();
    if (!line) continue;

    const [internalLoadNumber, brokerName, amountUsd, amountCad, submittedToName] = parseCsvLine(line);
    if (!internalLoadNumber) continue;

    const target = normalizeSubmissionTarget(submittedToName);
    const status = target ? "Submitted" : "Draft";

    await query(
      `INSERT INTO invoices (
         internal_load_number,
         broker_name,
         amount_usd,
         amount_cad,
         submitted_to_name,
         submission_target,
         status,
         source,
         updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'imported', NOW())
       ON CONFLICT (internal_load_number)
       DO UPDATE SET
         broker_name = EXCLUDED.broker_name,
         amount_usd = EXCLUDED.amount_usd,
         amount_cad = EXCLUDED.amount_cad,
         submitted_to_name = EXCLUDED.submitted_to_name,
         submission_target = EXCLUDED.submission_target,
         status = EXCLUDED.status,
         source = EXCLUDED.source,
         updated_at = NOW()`,
      [
        internalLoadNumber,
        brokerName || null,
        toNumberOrNull(amountUsd),
        toNumberOrNull(amountCad),
        submittedToName || null,
        target,
        status
      ]
    );

    imported += 1;
  }

  // eslint-disable-next-line no-console
  console.log(`Imported ${imported} invoice rows from ${resolvedPath}`);
}

run()
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error("Invoice import failed:", error);
    process.exit(1);
  });

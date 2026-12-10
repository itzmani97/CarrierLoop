import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { query, pool } from "../db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
    return { headers: [], data: [] };
  }

  const [headers, ...dataRows] = rows;
  const records = dataRows.map((dataRow) => {
    const record = {};
    headers.forEach((header, index) => {
      record[header] = dataRow[index] ?? "";
    });
    return record;
  });

  return { headers, data: records };
}

function convertToCsv(records, headers) {
  const headerRow = headers.map(h => `"${h.replace(/"/g, '""')}"`).join(",");
  const dataRows = records.map(r => {
    return headers.map(h => {
      const val = String(r[h] ?? "");
      return `"${val.replace(/"/g, '""')}"`;
    }).join(",");
  });
  return [headerRow, ...dataRows].join("\r\n");
}

async function fetchExistingLoadIds() {
  const result = await query("SELECT load_id FROM loads");
  return new Set(
    result.rows
      .map((row) => (row.load_id || "").trim().toLowerCase())
      .filter(Boolean)
  );
}

async function main() {
  const args = process.argv.slice(2);
  const csvPathArg = args.find(a => !a.startsWith("-"));
  
  if (!csvPathArg) {
    console.error("\n❌ Error: Please specify the path to your AFM CSV file.");
    console.log("Usage:\n  node src/scripts/filter-afm-csv.js \"C:\\path\\to\\afm_loads.csv\"\n");
    process.exit(1);
  }

  const csvPath = path.resolve(csvPathArg);
  console.log(`\n📖 Reading CSV file: ${csvPath}`);
  
  const csvText = await fs.readFile(csvPath, "utf8");
  const { headers, data: records } = parseCsv(csvText);
  
  if (records.length === 0) {
    console.error("❌ Error: CSV file is empty or has no rows.");
    process.exit(1);
  }

  console.log(`📋 Found ${records.length} total rows in CSV with headers: [${headers.join(", ")}]`);

  // Prioritize customer order / broker load ID headers
  let loadIdHeader = headers.find(h => {
    const clean = h.toLowerCase().replace(/[^a-z0-9#]/g, "");
    return [
      "customerorder#", "customerorder", "customerref#", "customerref", 
      "brokerload#", "brokerloadid", "loadno", "load#", "loadid", "loadnumber"
    ].includes(clean);
  });

  // Fallback search to other identifiers
  if (!loadIdHeader) {
    loadIdHeader = headers.find(h => {
      const clean = h.toLowerCase().replace(/[^a-z0-9#]/g, "");
      return [
        "reference", "refno", "ref#", "wo#", "order#", "orderno"
      ].includes(clean);
    });
  }

  // Final fallback to the first header
  if (!loadIdHeader) {
    loadIdHeader = headers[0];
  }

  console.log(`🎯 Auto-detected Load ID column for filtering: "${loadIdHeader}"`);

  console.log("🔍 Fetching existing Load IDs from TMS database...");
  const existingLoadIds = await fetchExistingLoadIds();
  console.log(`📦 Found ${existingLoadIds.size} existing loads in TMS database.`);

  const filtered = [];
  const duplicates = [];

  for (const record of records) {
    const rawVal = record[loadIdHeader];
    const val = (rawVal || "").trim().toLowerCase();
    
    if (existingLoadIds.has(val)) {
      duplicates.push(record);
    } else {
      filtered.push(record);
    }
  }

  console.log(`✅ Filtered out ${duplicates.length} duplicate loads that are already in TMS.`);
  console.log(`⭐️ ${filtered.length} loads are not in TMS and will be written to the output file.`);

  const ext = path.extname(csvPath);
  const base = path.basename(csvPath, ext);
  const dir = path.dirname(csvPath);
  const outPath = path.join(dir, `${base}-filtered-tms-only${ext}`);

  const outputCsvText = convertToCsv(filtered, headers);
  await fs.writeFile(outPath, outputCsvText, "utf8");

  console.log(`\n🎉 Done! Filtered CSV written successfully to:\n👉 ${outPath}\n`);
}

main()
  .catch((error) => {
    console.error("❌ Script failed with error:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end().catch(() => {});
  });

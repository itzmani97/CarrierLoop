import { query } from "../../db/pool.js";

// Helper to detect delimiter (tab or comma)
function detectDelimiter(line) {
  if (line.includes('\t')) return '\t';
  if (line.includes(';')) return ';';
  return ',';
}

// Helper to parse delimited line respecting quotes
function parseDelimitedLine(line, delimiter = ',') {
  if (delimiter === '\t') {
    return line.split('\t').map(s => s.replace(/^"|"$/g, '').trim());
  }
  const result = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += char;
    }
  }
  result.push(cur.trim());
  return result.map(s => s.replace(/^"|"$/g, '').trim());
}

function parseUsdAmount(val) {
  if (!val) return 0;
  const clean = val.replace(/[\$,\s\(\)]/g, '').replace(/^-/, '');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : Math.abs(num);
}

function parseDateToIso(dateStr) {
  if (!dateStr) return null;
  // Handle MM/DD/YYYY or YYYY-MM-DD
  const parts = dateStr.split(/[\/\-]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY-MM-DD
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    }
    // MM/DD/YYYY
    const mm = parts[0].padStart(2, '0');
    const dd = parts[1].padStart(2, '0');
    const yyyy = parts[2];
    return `${yyyy}-${mm}-${dd}`;
  }
  return dateStr;
}

const normalize = (s) => (s || "").replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

export async function parseAndPreviewTolls(csvText, exchangeRate = 1.40, organizationId = null) {
  const rate = Number(exchangeRate) > 0 ? Number(exchangeRate) : 1.40;
  const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    throw new Error("Toll report file is empty or does not contain data rows.");
  }

  const delimiter = detectDelimiter(lines[0]);
  const rawHeaders = parseDelimitedLine(lines[0], delimiter);
  const header = rawHeaders.map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  
  // Find column indexes
  const colTxn = header.findIndex(h => h.includes("txn") || h.includes("lanetxn") || h.includes("transno") || h.includes("trans") || h.includes("id"));
  const colTag = header.findIndex(h => h.includes("tag") || h.includes("plate") || h.includes("card"));
  const colAgency = header.findIndex(h => h.includes("agency") || h.includes("authority"));
  const colEntry = header.findIndex(h => h.includes("entry"));
  const colExit = header.findIndex(h => h.includes("exit") && !h.includes("time"));
  const colDirection = header.findIndex(h => h.includes("direction"));
  
  // Prefer exact 'axles' or 'class'
  let colClass = header.findIndex(h => h === "axles" || h === "axle" || h.includes("class"));
  if (colClass === -1) colClass = header.findIndex(h => h.includes("axle"));

  const colDate = header.findIndex(h => h.includes("date"));
  const colTime = header.findIndex(h => h.includes("time"));
  
  // Prefer exact 'charges', 'total', 'amount', or exclude 'per' / 'rate' / 'axle'
  let colAmount = header.findIndex(h => (h === "charges" || h === "charge" || h === "amount" || h === "total" || h === "toll" || h === "fare"));
  if (colAmount === -1) {
    colAmount = header.findIndex(h => (h.includes("amount") || h.includes("charge") || h.includes("toll") || h.includes("fare") || h.includes("total")) && !h.includes("per") && !h.includes("axle") && !h.includes("rate"));
  }
  if (colAmount === -1) {
    colAmount = header.findIndex(h => h.includes("amount") || h.includes("charge") || h.includes("toll"));
  }

  if (colTag === -1 || colAmount === -1 || (colDate === -1 && colTime === -1)) {
    throw new Error("Unable to recognize toll format. Please ensure the file has columns for Tag/Plate #, Date/Time, and Amount/Charges.");
  }

  // Fetch current fleet trucks to match tags/plates
  const trucksRes = await query(
    `SELECT id, unit_number, tag_number, plate FROM trucks ${organizationId ? "WHERE organization_id = $1" : ""}`,
    organizationId ? [organizationId] : []
  );
  const trucks = trucksRes.rows;

  const tagToTruck = new Map();
  const plateToTruck = new Map();
  trucks.forEach(t => {
    if (t.tag_number) {
      const nTag = normalize(t.tag_number);
      tagToTruck.set(nTag, t);
      tagToTruck.set(nTag.replace(/^0+/, ''), t);
    }
    if (t.plate) {
      plateToTruck.set(normalize(t.plate), t);
    }
  });

  const transactions = [];
  let totalUsd = 0;
  let totalCad = 0;
  let minDate = null;
  let maxDate = null;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseDelimitedLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    const rawTag = cols[colTag] || "";
    const cleanTag = rawTag.trim();
    if (!cleanTag) continue;

    const rawTxnId = colTxn !== -1 && cols[colTxn] ? cols[colTxn] : `TXN-${Date.now()}-${i}`;
    let agency = colAgency !== -1 ? cols[colAgency] : "";
    const entryPlaza = colEntry !== -1 ? cols[colEntry] : "";
    const exitPlaza = colExit !== -1 ? cols[colExit] : "";
    const direction = colDirection !== -1 ? cols[colDirection] : "";
    const classCode = colClass !== -1 ? cols[colClass] : "";

    // Parse date & time (handle separate Date/Time or single Date+Time column)
    let dateStr = null;
    let timeStr = "";
    if (colDate !== -1) {
      const rawDateVal = cols[colDate] || "";
      dateStr = parseDateToIso(rawDateVal.split(' ')[0]);
      timeStr = colTime !== -1 ? (cols[colTime] || "") : (rawDateVal.split(' ').slice(1).join(' ') || "");
    } else if (colTime !== -1) {
      const rawTimeVal = cols[colTime] || "";
      dateStr = parseDateToIso(rawTimeVal.split(' ')[0]);
      timeStr = rawTimeVal.split(' ').slice(1).join(' ');
    }

    if (!agency && direction) {
      agency = "Detroit Border";
    }

    const amountUsd = parseUsdAmount(cols[colAmount]);
    const amountCad = Math.round(amountUsd * rate * 100) / 100;

    totalUsd += amountUsd;
    totalCad += amountCad;

    if (dateStr) {
      if (!minDate || dateStr < minDate) minDate = dateStr;
      if (!maxDate || dateStr > maxDate) maxDate = dateStr;
    }

    // Attempt match: check plate match, then tag match (exact or stripped zeros)
    const normKey = normalize(cleanTag);
    const normKeyNoZeros = normKey.replace(/^0+/, '');
    const matchedTruck = plateToTruck.get(normKey) || tagToTruck.get(normKey) || tagToTruck.get(normKeyNoZeros);

    transactions.push({
      lane_txn_id: rawTxnId,
      tag_number: cleanTag,
      truck_id: matchedTruck ? matchedTruck.id : null,
      unit_number: matchedTruck ? matchedTruck.unit_number : "Unassigned",
      is_matched: !!matchedTruck,
      agency: agency || "Toll Authority",
      entry_plaza: entryPlaza,
      exit_plaza: exitPlaza || direction,
      class_code: classCode,
      toll_date: dateStr,
      exit_time: timeStr,
      amount_usd: amountUsd,
      exchange_rate: rate,
      amount_cad: amountCad
    });
  }

  // Aggregate by truck / tag
  const breakdownMap = new Map();
  transactions.forEach(t => {
    const key = t.truck_id ? `truck_${t.truck_id}` : `unassigned_${t.tag_number}`;
    if (!breakdownMap.has(key)) {
      breakdownMap.set(key, {
        truck_id: t.truck_id,
        unit_number: t.unit_number,
        tag_number: t.tag_number,
        is_matched: t.is_matched,
        count: 0,
        total_usd: 0,
        total_cad: 0
      });
    }
    const item = breakdownMap.get(key);
    item.count += 1;
    item.total_usd = Math.round((item.total_usd + t.amount_usd) * 100) / 100;
    item.total_cad = Math.round((item.total_cad + t.amount_cad) * 100) / 100;
  });

  const truckBreakdown = Array.from(breakdownMap.values()).sort((a, b) => {
    if (a.is_matched !== b.is_matched) return a.is_matched ? -1 : 1;
    return b.total_cad - a.total_cad;
  });

  return {
    summary: {
      total_transactions: transactions.length,
      total_usd: Math.round(totalUsd * 100) / 100,
      total_cad: Math.round(totalCad * 100) / 100,
      matched_count: transactions.filter(t => t.is_matched).length,
      unmatched_count: transactions.filter(t => !t.is_matched).length,
      exchange_rate: rate,
      date_from: minDate,
      date_to: maxDate
    },
    truck_breakdown: truckBreakdown,
    transactions: transactions
  };
}

export async function importTolls(transactions, exchangeRate = 1.40, organizationId = null) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    throw new Error("No transactions provided to import.");
  }

  let insertedCount = 0;
  let skippedCount = 0;

  for (const t of transactions) {
    const res = await query(`
      INSERT INTO toll_transactions (
        lane_txn_id, tag_number, truck_id, unit_number, agency,
        entry_plaza, exit_plaza, class_code, toll_date, exit_time,
        amount_usd, exchange_rate, amount_cad, organization_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, COALESCE($14, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID))
      ON CONFLICT (lane_txn_id) DO NOTHING
      RETURNING id
    `, [
      t.lane_txn_id,
      t.tag_number,
      t.truck_id || null,
      t.unit_number || "Unassigned",
      t.agency || null,
      t.entry_plaza || null,
      t.exit_plaza || null,
      t.class_code || null,
      t.toll_date,
      t.exit_time || null,
      t.amount_usd,
      t.exchange_rate || exchangeRate || 1.40,
      t.amount_cad,
      organizationId
    ]);

    if (res.rows.length > 0) {
      insertedCount++;
    } else {
      skippedCount++;
    }
  }

  return {
    imported_count: insertedCount,
    duplicate_skipped: skippedCount,
    total_processed: transactions.length
  };
}

// Automatically re-assign any unassigned tolls when a tag_number is added/updated in Fleet
export async function syncUnassignedTolls(identifier, truckId, unitNumber) {
  if (!identifier || !truckId) return 0;
  const clean = identifier.trim();
  const cleanStripped = clean.replace(/^0+/, '');
  const cleanAlphanum = clean.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

  const res = await query(`
    UPDATE toll_transactions
    SET truck_id = $1,
        unit_number = $2,
        updated_at = NOW()
    WHERE (
      TRIM(LOWER(tag_number)) = LOWER($3)
      OR TRIM(LOWER(tag_number)) = LOWER($4)
      OR LOWER(REGEXP_REPLACE(tag_number, '[^a-zA-Z0-9]', '', 'g')) = $5
    ) AND (truck_id IS NULL OR unit_number IS NULL OR unit_number = 'Unassigned')
    RETURNING id
  `, [truckId, unitNumber, clean, cleanStripped, cleanAlphanum]);

  return res.rows.length;
}

export async function listTolls({
  month = null,
  startDate = null,
  endDate = null,
  truckId = null,
  unassignedOnly = false,
  limit = 1000,
  organizationId = null
}) {
  const params = [];
  const conditions = [];

  if (organizationId) {
    params.push(organizationId);
    conditions.push(`organization_id = $${params.length}`);
  }

  if (startDate) {
    params.push(startDate);
    conditions.push(`toll_date >= $${params.length}::date`);
  }

  if (endDate) {
    params.push(endDate);
    conditions.push(`toll_date <= $${params.length}::date`);
  }

  if (month && !startDate && !endDate) {
    params.push(`${month}-01`);
    conditions.push(`DATE_TRUNC('month', toll_date) = DATE_TRUNC('month', $${params.length}::date)`);
  }

  if (truckId) {
    params.push(truckId);
    conditions.push(`truck_id = $${params.length}`);
  }

  if (unassignedOnly) {
    conditions.push(`(truck_id IS NULL OR unit_number IS NULL OR unit_number = 'Unassigned')`);
  }


  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit);
  const limitIdx = params.length;

  const result = await query(`
    SELECT id, lane_txn_id, tag_number, truck_id, unit_number, agency,
           entry_plaza, exit_plaza, class_code, toll_date, exit_time,
           amount_usd, exchange_rate, amount_cad, created_at
    FROM toll_transactions
    ${whereSql}
    ORDER BY toll_date DESC, exit_time DESC NULLS LAST, id DESC
    LIMIT $${limitIdx}
  `, params);

  // Also get summary
  const summaryParams = params.slice(0, -1);
  const summaryRes = await query(`
    SELECT COUNT(*)::int as total_count,
           COALESCE(SUM(amount_usd), 0)::numeric as total_usd,
           COALESCE(SUM(amount_cad), 0)::numeric as total_cad,
           COUNT(CASE WHEN truck_id IS NULL OR unit_number = 'Unassigned' THEN 1 END)::int as unassigned_count
    FROM toll_transactions
    ${whereSql}
  `, summaryParams);

  return {
    rows: result.rows.map(r => ({
      ...r,
      amount_usd: Number(r.amount_usd),
      exchange_rate: Number(r.exchange_rate),
      amount_cad: Number(r.amount_cad)
    })),
    summary: {
      total_count: summaryRes.rows[0]?.total_count || 0,
      total_usd: Number(summaryRes.rows[0]?.total_usd || 0),
      total_cad: Number(summaryRes.rows[0]?.total_cad || 0),
      unassigned_count: summaryRes.rows[0]?.unassigned_count || 0
    }
  };
}

export async function getUnassignedTagsSummary(organizationId = null) {
  const params = [];
  let where = `WHERE (truck_id IS NULL OR unit_number IS NULL OR unit_number = 'Unassigned')`;
  if (organizationId) {
    params.push(organizationId);
    where += ` AND organization_id = $1`;
  }

  const res = await query(`
    SELECT tag_number,
           COUNT(*)::int as count,
           COALESCE(SUM(amount_usd), 0)::numeric as total_usd,
           COALESCE(SUM(amount_cad), 0)::numeric as total_cad,
           MIN(toll_date) as first_date,
           MAX(toll_date) as last_date
    FROM toll_transactions
    ${where}
    GROUP BY tag_number
    ORDER BY count DESC
  `, params);

  return res.rows.map(r => ({
    tag_number: r.tag_number,
    count: Number(r.count),
    total_usd: Number(r.total_usd),
    total_cad: Number(r.total_cad),
    first_date: r.first_date,
    last_date: r.last_date
  }));
}

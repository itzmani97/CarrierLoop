import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { query } from "../../db/pool.js";

// Helper to detect delimiter
function detectDelimiter(line) {
  if (line.includes('\t')) return '\t';
  if (line.includes(';')) return ';';
  if (line.includes(',')) return ',';
  return ' ';
}

function normalizeDate(str) {
  if (!str) return null;
  const s = String(str).trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) {
    const [m, d, y] = s.split('/');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(s)) {
    const [y, m, d] = s.split('/');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return s;
}

function isDateToken(str) {
  if (!str) return false;
  const s = String(str).trim();
  return /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(s) || /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s);
}

function normalizeInvoice(str) {
  if (!str) return str;
  const s = String(str).trim();
  // If numeric and 1-6 digits (standard Esso 6-digit invoice stripped of leading zeros by Excel)
  if (/^\d{1,6}$/.test(s)) {
    return s.padStart(6, '0');
  }
  return s;
}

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

/**
 * Extract clean line-by-line text from vector PDF using pdfjs-dist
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

    // Group items by vertical position y (tolerance 5px to avoid splitting table cells)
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

    // Sort lines by y descending (top of page down to bottom)
    lineBuckets.sort((a, b) => b.y - a.y);
    for (const bucket of lineBuckets) {
      // Sort items left-to-right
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

function parseRowFromLine(line, prev = null) {
  const cleanLine = line.trim();
  if (!cleanLine) return null;

  // Ignore page footers / header lines / group total rows
  const lower = cleanLine.toLowerCase();
  if (
    cleanLine.startsWith("Transaction Report") ||
    cleanLine.startsWith("Carrier:") ||
    cleanLine.startsWith("Card # Tran Date") ||
    lower.startsWith("card,") ||
    lower.startsWith("card\t") ||
    lower.startsWith("card #") ||
    cleanLine.startsWith("Group:") ||
    cleanLine.startsWith("Totals") ||
    cleanLine.startsWith("Total Fuel") ||
    cleanLine.startsWith("Grand Totals") ||
    cleanLine.startsWith("Page ") ||
    cleanLine.includes("Avg PPU")
  ) {
    return null;
  }

  // 1. Check if continuation row (e.g. "DEFD 1.982 18.73 140.58 N CAD / Liters" or "DEFD 1.982 18.73 140.58")
  const contMatch = cleanLine.match(/^(ULSD|DEFD|ULSR|DEF|DSL|DIESEL)\s+([\d\.]+)\s+([\d\.,]+)\s+([\d\.,]+)(?:\s+[A-Z])?(?:\s+[A-Za-z]+(?:\s*\/\s*[A-Za-z]+)?)?\s*$/i);
  if (contMatch && prev) {
    const item = contMatch[1].toUpperCase();
    const unitPrice = parseFloat(contMatch[2]) || 0;
    const qty = parseFloat(contMatch[3].replace(/,/g, '')) || 0;
    const amt = parseFloat(contMatch[4].replace(/,/g, '')) || 0;
    return {
      card_number: prev.card_number,
      transaction_date: prev.transaction_date,
      invoice_number: prev.invoice_number,
      unit_number: prev.unit_number,
      driver_name: prev.driver_name || null,
      odometer: prev.odometer || null,
      location_name: prev.location_name,
      city: prev.city,
      state_province: prev.state_province,
      fee: 0,
      item_type: item,
      unit_price: unitPrice,
      quantity: qty,
      amount: amt,
      total_amount: amt,
      currency: prev.currency || "CAD",
      unit_of_measure: prev.unit_of_measure || "Liters"
    };
  }

  // 2. Standard Esso / Commercial Transaction Line regex:
  // Ends with: <Fee: d.dd> <Item> <Price> <Qty> <Amt> [DB: N] [Currency: CAD / Liters]
  const endRegex = /\s+(\d+(?:\.\d+)?)\s+(ULSD|DEFD|ULSR|DEF|DSL|DIESEL)\s+([\d\.]+)\s+([\d\.,]+)\s+([\d\.,]+)(?:\s+[A-Z])?(?:\s+[A-Za-z]+(?:\s*\/\s*[A-Za-z]+)?)?\s*$/i;
  const endMatch = cleanLine.match(endRegex);

  if (endMatch) {
    const fee = parseFloat(endMatch[1]) || 0;
    const item = endMatch[2].toUpperCase();
    const unitPrice = parseFloat(endMatch[3]) || 0;
    const qty = parseFloat(endMatch[4].replace(/,/g, '')) || 0;
    const amt = parseFloat(endMatch[5].replace(/,/g, '')) || 0;

    const prefix = cleanLine.substring(0, endMatch.index).trim();
    const tokens = prefix.split(/\s+/);
    
    // Find date index (YYYY-MM-DD or M/D/YYYY or MM/DD/YYYY)
    const dateIdx = tokens.findIndex(t => isDateToken(t));
    if (dateIdx !== -1 && dateIdx + 2 < tokens.length) {
      const cardNumber = tokens.slice(0, dateIdx).join("") || tokens[0];
      const tranDate = normalizeDate(tokens[dateIdx]);
      const invoice = normalizeInvoice(tokens[dateIdx + 1]);
      const unitNumber = tokens[dateIdx + 2];

      const stateProv = tokens[tokens.length - 1];
      const middleTokens = tokens.slice(dateIdx + 3, tokens.length - 1);

      let odometer = null;
      let locTokens = middleTokens;
      if (middleTokens.length > 0 && /^\d{2,}$/.test(middleTokens[0])) {
        odometer = middleTokens[0];
        locTokens = middleTokens.slice(1);
      } else if (middleTokens.length > 0 && middleTokens[0] === "1") {
        locTokens = middleTokens.slice(1);
      }

      const locationStr = locTokens.join(" ") || "Fuel Station";
      const totalAmount = Math.round((amt + fee) * 100) / 100;

      return {
        card_number: cardNumber,
        transaction_date: tranDate,
        invoice_number: invoice,
        unit_number: unitNumber,
        driver_name: null,
        odometer: odometer ? parseFloat(odometer) : null,
        location_name: locationStr,
        city: locationStr,
        state_province: stateProv,
        fee: fee,
        item_type: item,
        unit_price: unitPrice,
        quantity: qty,
        amount: amt,
        total_amount: totalAmount,
        currency: "CAD",
        unit_of_measure: "Liters"
      };
    }
  }

  // 3. Fallback CSV delimiter parsing
  const delim = detectDelimiter(cleanLine);
  if (delim === ',' || delim === ';' || delim === '\t') {
    const cols = parseDelimitedLine(cleanLine, delim);
    const isCol1Date = isDateToken(cols[1]);
    const isCol0Date = isDateToken(cols[0]);
    if (cols.length >= 8 && (isCol1Date || isCol0Date)) {
      const dateCol = isCol1Date ? 1 : 0;
      const cardCol = dateCol === 1 ? 0 : 1;
      const fee = parseFloat(String(cols[9] || "0").replace(/[^\d\.]/g, '')) || 0;
      const amt = parseFloat(String(cols[13] || cols[12] || "0").replace(/[^\d\.]/g, '')) || 0;
      return {
        card_number: cols[cardCol],
        transaction_date: normalizeDate(cols[dateCol]),
        invoice_number: normalizeInvoice(cols[dateCol + 1]) || `INV-${Date.now()}`,
        unit_number: cols[dateCol + 2] || "Unassigned",
        driver_name: cols[dateCol + 3] || null,
        odometer: parseFloat(cols[dateCol + 4]) || null,
        location_name: cols[dateCol + 5] || "",
        city: cols[dateCol + 6] || "",
        state_province: cols[dateCol + 7] || "",
        fee: fee,
        item_type: (cols[10] || "ULSD").toUpperCase(),
        unit_price: parseFloat(cols[11]) || 0,
        quantity: parseFloat(String(cols[12] || "0").replace(/[^\d\.]/g, '')) || 0,
        amount: amt,
        total_amount: Math.round((amt + fee) * 100) / 100,
        currency: "CAD",
        unit_of_measure: "Liters"
      };
    }
  }

  return null;
}


export async function parseAndPreviewFuel(rawText, organizationId = null) {
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    throw new Error("The uploaded fuel report appears to be empty.");
  }

  // Fetch fleet trucks for unit matching
  const trucksRes = await query(
    `SELECT id, unit_number, vin, tag_number FROM trucks ${organizationId ? "WHERE organization_id = $1" : ""}`,
    organizationId ? [organizationId] : []
  );
  const trucks = trucksRes.rows;
  const unitToTruck = new Map();
  trucks.forEach(t => {
    if (t.unit_number) {
      unitToTruck.set(t.unit_number.trim().toLowerCase(), t);
      // Also match without leading zero or trailing chars
      unitToTruck.set(t.unit_number.trim().replace(/^0+/, '').toLowerCase(), t);
    }
  });

  const transactions = [];
  let lastRow = null;

  for (const line of lines) {
    const parsed = parseRowFromLine(line, lastRow);
    if (parsed) {
      const normUnit = (parsed.unit_number || "").trim().toLowerCase();
      const normUnitNoZeros = normUnit.replace(/^0+/, '');
      const matchedTruck = unitToTruck.get(normUnit) || unitToTruck.get(normUnitNoZeros);

      parsed.truck_id = matchedTruck ? matchedTruck.id : null;
      parsed.is_matched = !!matchedTruck;

      transactions.push(parsed);
      lastRow = parsed;
    }
  }

  if (transactions.length === 0) {
    throw new Error("Could not parse fuel transactions. Please make sure the file contains transaction rows with Card #, Date, Invoice, Unit #, Item, Qty, Amount, and Fees.");
  }

  // Aggregate totals
  let totalFuelAmt = 0;
  let totalFees = 0;
  let grandTotal = 0;
  let totalQty = 0;
  let minDate = null;
  let maxDate = null;

  const unitBreakdownMap = new Map();

  for (const t of transactions) {
    totalFuelAmt += t.amount;
    totalFees += t.fee;
    grandTotal += t.total_amount;
    totalQty += t.quantity;

    if (t.transaction_date) {
      if (!minDate || t.transaction_date < minDate) minDate = t.transaction_date;
      if (!maxDate || t.transaction_date > maxDate) maxDate = t.transaction_date;
    }

    const uKey = t.unit_number || "Unassigned";
    if (!unitBreakdownMap.has(uKey)) {
      unitBreakdownMap.set(uKey, {
        unit_number: uKey,
        truck_id: t.truck_id,
        is_matched: t.is_matched,
        card_numbers: new Set(),
        count: 0,
        ulsd_litres: 0,
        ulsd_amount: 0,
        def_litres: 0,
        def_amount: 0,
        ulsr_litres: 0,
        ulsr_amount: 0,
        total_litres: 0,
        fuel_amount: 0,
        fees_amount: 0,
        grand_total: 0
      });
    }

    const item = unitBreakdownMap.get(uKey);
    item.count += 1;
    if (t.card_number) item.card_numbers.add(t.card_number);
    item.total_litres += t.quantity;
    item.fuel_amount += t.amount;
    item.fees_amount += t.fee;
    item.grand_total += t.total_amount;

    const isDef = t.item_type === "DEFD" || (t.item_type || "").toUpperCase().includes("DEF");
    if (isDef) {
      item.def_litres += t.quantity;
      item.def_amount += t.amount;
    } else {
      item.ulsd_litres += t.quantity;
      item.ulsd_amount += t.amount;
      if (t.item_type === "ULSR") {
        item.ulsr_litres += t.quantity;
        item.ulsr_amount += t.amount;
      }
    }
  }

  const unitBreakdown = Array.from(unitBreakdownMap.values()).map(u => ({
    ...u,
    card_numbers: Array.from(u.card_numbers).join(", "),
    ulsd_litres: Math.round(u.ulsd_litres * 100) / 100,
    ulsd_amount: Math.round(u.ulsd_amount * 100) / 100,
    def_litres: Math.round(u.def_litres * 100) / 100,
    def_amount: Math.round(u.def_amount * 100) / 100,
    total_litres: Math.round(u.total_litres * 100) / 100,
    fuel_amount: Math.round(u.fuel_amount * 100) / 100,
    fees_amount: Math.round(u.fees_amount * 100) / 100,
    grand_total: Math.round(u.grand_total * 100) / 100
  })).sort((a, b) => b.grand_total - a.grand_total);

  return {
    summary: {
      total_transactions: transactions.length,
      total_fuel_amount: Math.round(totalFuelAmt * 100) / 100,
      total_fees: Math.round(totalFees * 100) / 100,
      grand_total: Math.round(grandTotal * 100) / 100,
      total_litres: Math.round(totalQty * 100) / 100,
      matched_count: transactions.filter(t => t.is_matched).length,
      unmatched_count: transactions.filter(t => !t.is_matched).length,
      date_from: minDate,
      date_to: maxDate
    },
    unit_breakdown: unitBreakdown,
    transactions: transactions
  };
}

export async function importFuelTransactions(transactions, organizationId = null) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    throw new Error("No transactions provided to import.");
  }

  let insertedCount = 0;
  let skippedCount = 0;

  for (const t of transactions) {
    const normInvoice = normalizeInvoice(t.invoice_number);
    const res = await query(`
      INSERT INTO fuel_transactions (
        card_number, transaction_date, invoice_number, truck_id, unit_number,
        driver_name, odometer, location_name, city, state_province, fee,
        item_type, unit_price, quantity, amount, total_amount, currency, unit_of_measure, organization_id
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10, $11,
        $12, $13, $14, $15, $16, $17, $18, COALESCE($19, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID)
      )
      ON CONFLICT (card_number, invoice_number, item_type, transaction_date, amount) DO NOTHING
      RETURNING id
    `, [
      t.card_number,
      t.transaction_date,
      normInvoice,
      t.truck_id || null,
      t.unit_number,
      t.driver_name || null,
      t.odometer || null,
      t.location_name || null,
      t.city || null,
      t.state_province || null,
      t.fee || 0,
      t.item_type,
      t.unit_price || null,
      t.quantity || 0,
      t.amount,
      t.total_amount || Math.round(((t.amount || 0) + (t.fee || 0)) * 100) / 100,
      t.currency || "CAD",
      t.unit_of_measure || "Liters",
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

export async function deleteFuelTransaction(id, organizationId = null) {
  const params = [id];
  let sql = `DELETE FROM fuel_transactions WHERE id = $1`;
  if (organizationId) {
    params.push(organizationId);
    sql += ` AND organization_id = $2`;
  }
  sql += ` RETURNING id`;
  const res = await query(sql, params);
  if (res.rows.length === 0) {
    throw new Error("Fuel transaction not found or unauthorized.");
  }
  return { success: true, id: res.rows[0].id };
}

export async function listFuelTransactions({
  month = null,
  startDate = null,
  endDate = null,
  truckId = null,
  unitNumber = null,
  limit = 2000,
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
    conditions.push(`transaction_date >= $${params.length}::date`);
  }

  if (endDate) {
    params.push(endDate);
    conditions.push(`transaction_date <= $${params.length}::date`);
  }

  if (month && !startDate && !endDate) {
    params.push(`${month}-01`);
    conditions.push(`DATE_TRUNC('month', transaction_date) = DATE_TRUNC('month', $${params.length}::date)`);
  }

  if (truckId) {
    params.push(truckId);
    conditions.push(`truck_id = $${params.length}`);
  }

  if (unitNumber) {
    params.push(unitNumber);
    conditions.push(`unit_number = $${params.length}`);
  }


  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // Summary aggregation
  const sumRes = await query(`
    SELECT 
      COUNT(*)::int AS total_count,
      COALESCE(SUM(amount), 0)::numeric AS total_fuel_amount,
      COALESCE(SUM(fee), 0)::numeric AS total_fees,
      COALESCE(SUM(total_amount), 0)::numeric AS grand_total,
      COALESCE(SUM(quantity), 0)::numeric AS total_litres,
      COALESCE(SUM(CASE WHEN item_type NOT IN ('DEFD', 'DEF') AND NOT (item_type ILIKE '%DEF%') THEN quantity ELSE 0 END), 0)::numeric AS ulsd_litres,
      COALESCE(SUM(CASE WHEN item_type NOT IN ('DEFD', 'DEF') AND NOT (item_type ILIKE '%DEF%') THEN amount ELSE 0 END), 0)::numeric AS ulsd_amount,
      COALESCE(SUM(CASE WHEN item_type IN ('DEFD', 'DEF') OR item_type ILIKE '%DEF%' THEN quantity ELSE 0 END), 0)::numeric AS def_litres,
      COALESCE(SUM(CASE WHEN item_type IN ('DEFD', 'DEF') OR item_type ILIKE '%DEF%' THEN amount ELSE 0 END), 0)::numeric AS def_amount
    FROM fuel_transactions
    ${whereClause}
  `, params);

  // Rows query
  params.push(limit);
  const rowsRes = await query(`
    SELECT 
      id, card_number, transaction_date::text, invoice_number,
      truck_id, unit_number, driver_name, odometer, location_name,
      city, state_province, fee, item_type, unit_price, quantity,
      amount, total_amount, currency, unit_of_measure, created_at
    FROM fuel_transactions
    ${whereClause}
    ORDER BY transaction_date DESC, id DESC
    LIMIT $${params.length}
  `, params);

  const summary = sumRes.rows[0] || {
    total_count: 0,
    total_fuel_amount: 0,
    total_fees: 0,
    grand_total: 0,
    total_litres: 0,
    ulsd_litres: 0,
    ulsd_amount: 0,
    def_litres: 0,
    def_amount: 0
  };

  return {
    rows: rowsRes.rows,
    summary: {
      total_count: parseInt(summary.total_count, 10) || 0,
      total_fuel_amount: parseFloat(summary.total_fuel_amount) || 0,
      total_fees: parseFloat(summary.total_fees) || 0,
      grand_total: parseFloat(summary.grand_total) || 0,
      total_litres: parseFloat(summary.total_litres) || 0,
      ulsd_litres: parseFloat(summary.ulsd_litres) || 0,
      ulsd_amount: parseFloat(summary.ulsd_amount) || 0,
      def_litres: parseFloat(summary.def_litres) || 0,
      def_amount: parseFloat(summary.def_amount) || 0
    }
  };
}

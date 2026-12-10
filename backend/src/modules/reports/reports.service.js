import PDFDocument from "pdfkit";
import { query } from "../../db/pool.js";

const PAGE_MARGIN = 36;
const HEADER_BAND_HEIGHT = 28;
const ROW_HEIGHT = 34;
const TABLE_HEADER_HEIGHT = 22;
const FOOTER_HEIGHT = 24;
const PAGE_SIZE = "A4";
const PAGE_LAYOUT = "landscape";
const TABLE_COLUMNS = [
  { key: "load_id", label: "Load No", width: 70, align: "left" },
  { key: "stage", label: "Stage", width: 68, align: "left" },
  { key: "broker_name", label: "Broker", width: 118, align: "left" },
  { key: "pickup", label: "Pickup", width: 118, align: "left" },
  { key: "delivery", label: "Delivery", width: 118, align: "left" },
  { key: "driver_name", label: "Driver", width: 78, align: "left" },
  { key: "truck_unit", label: "Truck", width: 48, align: "left" },
  { key: "trailer_number", label: "Trailer", width: 54, align: "left" },
  { key: "rate", label: "Rate", width: 62, align: "right" },
  { key: "miles", label: "Miles", width: 46, align: "right" }
];

function appendDateWindow(where, params, filters) {
  const windowKey = filters.window || "today";

  if (windowKey === "all") return;

  if (windowKey === "today") {
    where.push(
      "(l.pickup_datetime >= DATE_TRUNC('day', NOW()) AND l.pickup_datetime < DATE_TRUNC('day', NOW()) + INTERVAL '1 day' OR l.delivery_datetime >= DATE_TRUNC('day', NOW()) AND l.delivery_datetime < DATE_TRUNC('day', NOW()) + INTERVAL '1 day')"
    );
    return;
  }

  if (windowKey === "tomorrow") {
    where.push(
      "(l.pickup_datetime >= DATE_TRUNC('day', NOW()) + INTERVAL '1 day' AND l.pickup_datetime < DATE_TRUNC('day', NOW()) + INTERVAL '2 day' OR l.delivery_datetime >= DATE_TRUNC('day', NOW()) + INTERVAL '1 day' AND l.delivery_datetime < DATE_TRUNC('day', NOW()) + INTERVAL '2 day')"
    );
    return;
  }

  if (windowKey === "7d") {
    where.push(
      "(l.pickup_datetime >= DATE_TRUNC('day', NOW()) AND l.pickup_datetime < DATE_TRUNC('day', NOW()) + INTERVAL '7 day' OR l.delivery_datetime >= DATE_TRUNC('day', NOW()) AND l.delivery_datetime < DATE_TRUNC('day', NOW()) + INTERVAL '7 day')"
    );
    return;
  }

  if (windowKey === "custom") {
    if (filters.date_from) {
      params.push(filters.date_from);
      where.push(`(l.pickup_datetime >= $${params.length} OR l.delivery_datetime >= $${params.length})`);
    }
    if (filters.date_to) {
      params.push(filters.date_to);
      where.push(`(l.pickup_datetime <= $${params.length} OR l.delivery_datetime <= $${params.length})`);
    }
  }
}

export async function fetchLoadsForReport(filters) {
  const where = [];
  const params = [];

  appendDateWindow(where, params, filters);

  if (filters.stage) {
    params.push(filters.stage);
    where.push(`l.stage = $${params.length}`);
  }
  if (filters.currency) {
    params.push(filters.currency);
    where.push(`l.currency = $${params.length}`);
  }
  if (filters.broker_name) {
    params.push(`%${filters.broker_name}%`);
    where.push(`l.broker_name ILIKE $${params.length}`);
  }
  if (filters.pickup_city) {
    params.push(`%${filters.pickup_city}%`);
    where.push(`l.pickup_city ILIKE $${params.length}`);
  }
  if (filters.delivery_city) {
    params.push(`%${filters.delivery_city}%`);
    where.push(`l.delivery_city ILIKE $${params.length}`);
  }
  if (filters.driver_id) {
    params.push(filters.driver_id);
    where.push(`l.assigned_driver = $${params.length}`);
  }
  if (filters.truck_id) {
    params.push(filters.truck_id);
    where.push(`l.assigned_truck = $${params.length}`);
  }
  if (filters.trailer_id) {
    params.push(filters.trailer_id);
    where.push(`l.assigned_trailer = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const result = await query(
    `SELECT l.id,
            l.load_id,
            l.broker_name,
            l.pickup_city,
            l.pickup_datetime,
            l.pickup_window_end,
            l.delivery_city,
            l.delivery_datetime,
            l.delivery_window_end,
            l.rate,
            l.currency,
            l.miles,
            l.stage,
            d.full_name AS driver_name,
            t.unit_number AS truck_unit,
            tr.trailer_number
     FROM loads l
     LEFT JOIN drivers d ON d.id = l.assigned_driver
     LEFT JOIN trucks t ON t.id = l.assigned_truck
     LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
     ${whereSql}
     ORDER BY l.pickup_datetime ASC, l.delivery_datetime ASC`,
    params
  );

  return result.rows;
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-US", {
    timeZone: "America/Toronto",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function formatCompactDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function formatMoney(value, currency) {
  const numeric = Number(value || 0);
  const prefix = currency || "USD";
  return `${prefix} ${numeric.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatMiles(value) {
  const numeric = Number(value || 0);
  return numeric.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function truncateText(value, maxLength) {
  const text = (value || "-").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 1))}\u2026`;
}

function buildSummary(rows) {
  const stageCounts = new Map();
  let totalMiles = 0;
  let assignedCount = 0;
  const brokerCounts = new Map();
  const revenueByCurrency = new Map();
  const rateCountsByCurrency = new Map();

  for (const row of rows) {
    const rate = Number(row.rate || 0);
    const miles = Number(row.miles || 0);
    const currency = row.currency || "USD";
    const broker = (row.broker_name || "Unknown").trim() || "Unknown";

    totalMiles += miles;
    stageCounts.set(row.stage || "Unknown", (stageCounts.get(row.stage || "Unknown") || 0) + 1);
    brokerCounts.set(broker, (brokerCounts.get(broker) || 0) + 1);
    revenueByCurrency.set(currency, (revenueByCurrency.get(currency) || 0) + rate);
    rateCountsByCurrency.set(currency, (rateCountsByCurrency.get(currency) || 0) + (rate ? 1 : 0));

    if (row.driver_name || row.truck_unit || row.trailer_number) {
      assignedCount += 1;
    }
  }

  const totalLoads = rows.length;
  const averageMiles = totalLoads ? totalMiles / totalLoads : 0;

  return {
    totalLoads,
    totalMiles,
    averageMiles,
    assignedCount,
    unassignedCount: Math.max(0, totalLoads - assignedCount),
    stageCounts: Array.from(stageCounts.entries()).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])),
    brokerCounts: Array.from(brokerCounts.entries()).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).slice(0, 8),
    revenueByCurrency: Array.from(revenueByCurrency.entries()).map(([currency, total]) => ({
      currency,
      total,
      averageRate: (rateCountsByCurrency.get(currency) || 0) > 0 ? total / rateCountsByCurrency.get(currency) : 0
    }))
  };
}

export async function fetchLoadsReportData(filters) {
  const rows = await fetchLoadsForReport(filters);
  return {
    rows,
    summary: buildSummary(rows)
  };
}

function buildFilterEntries(filters) {
  return [
    ["Window", filters.window || "today"],
    ["Stage", filters.stage],
    ["Currency", filters.currency],
    ["Broker", filters.broker_name],
    ["Pickup City", filters.pickup_city],
    ["Delivery City", filters.delivery_city],
    ["Date From", filters.date_from ? formatDateTime(filters.date_from) : null],
    ["Date To", filters.date_to ? formatDateTime(filters.date_to) : null]
  ].filter(([, value]) => value);
}

function drawPageFrame(doc, pageNumber, generatedAt) {
  const pageWidth = doc.page.width;
  const left = PAGE_MARGIN;
  const right = pageWidth - PAGE_MARGIN;
  const top = PAGE_MARGIN;
  const footerY = doc.page.height - PAGE_MARGIN - FOOTER_HEIGHT;

  doc.save();
  doc.roundedRect(left, top, right - left, HEADER_BAND_HEIGHT, 8).fill("#103c34");
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(16).text("CarrierLoop", left + 12, top + 7, { width: 220 });
  doc.font("Helvetica").fontSize(9).text(`Page ${pageNumber}`, right - 60, top + 9, { width: 48, align: "right" });
  doc.restore();

  doc.save();
  doc.moveTo(left, footerY).lineTo(right, footerY).lineWidth(0.7).strokeColor("#d6ddd9").stroke();
  doc.fillColor("#5c6b67").font("Helvetica").fontSize(8);
  doc.text("CarrierLoop Load Report", left, footerY + 8, { width: 220 });
  doc.text(`Generated ${generatedAt.toLocaleString()}`, right - 220, footerY + 8, { width: 220, align: "right" });
  doc.restore();
}

function drawIntro(doc, filters, summary, generatedAt) {
  const left = PAGE_MARGIN;
  const contentWidth = doc.page.width - PAGE_MARGIN * 2;
  let y = PAGE_MARGIN + HEADER_BAND_HEIGHT + 16;

  doc.fillColor("#12221d").font("Helvetica-Bold").fontSize(18).text("Load Report", left, y, { width: contentWidth });
  y += 24;
  doc.fillColor("#4f5f5a").font("Helvetica").fontSize(10).text(`Generated: ${generatedAt.toLocaleString()}`, left, y, { width: contentWidth });
  y += 18;

  const filterEntries = buildFilterEntries(filters);
  if (filterEntries.length > 0) {
    doc.fillColor("#12221d").font("Helvetica-Bold").fontSize(10).text("Applied Filters", left, y, { width: 140 });
    y += 14;
    const filterText = filterEntries.map(([key, value]) => `${key}: ${value}`).join("  |  ");
    doc.fillColor("#4f5f5a").font("Helvetica").fontSize(9).text(filterText, left, y, { width: contentWidth });
    y += 30;
  }

  const cardGap = 12;
  const cardWidth = Math.floor((contentWidth - cardGap * 2) / 3);
  const cards = [
    ["Total Loads", String(summary.totalLoads)],
    [
      "Revenue",
      summary.revenueByCurrency.length
        ? summary.revenueByCurrency.map((item) => formatMoney(item.total, item.currency)).join(" | ")
        : formatMoney(0, filters.currency || "USD")
    ],
    ["Total Miles", formatMiles(summary.totalMiles)]
  ];

  cards.forEach(([label, value], index) => {
    const x = left + index * (cardWidth + cardGap);
    doc.save();
    doc.roundedRect(x, y, cardWidth, 48, 8).fill(index === 0 ? "#e8f1ee" : "#f4f7f6");
    doc.fillColor("#51645d").font("Helvetica").fontSize(9).text(label, x + 12, y + 10, { width: cardWidth - 24 });
    doc.fillColor("#12221d").font("Helvetica-Bold").fontSize(15).text(value, x + 12, y + 23, { width: cardWidth - 24 });
    doc.restore();
  });
  y += 62;

  const stageText = summary.stageCounts.length
    ? summary.stageCounts.map(([stage, count]) => `${stage}: ${count}`).join("  |  ")
    : "No matching loads";
  doc.fillColor("#12221d").font("Helvetica-Bold").fontSize(10).text("Stage Summary", left, y, { width: 160 });
  y += 14;
  doc.fillColor("#4f5f5a").font("Helvetica").fontSize(9).text(stageText, left, y, { width: contentWidth });

  y += 18;
  const assignmentText = `Assigned: ${summary.assignedCount}  |  Unassigned: ${summary.unassignedCount}  |  Avg Miles: ${formatMiles(summary.averageMiles)}`;
  doc.fillColor("#12221d").font("Helvetica-Bold").fontSize(10).text("Ops Snapshot", left, y, { width: 160 });
  y += 14;
  doc.fillColor("#4f5f5a").font("Helvetica").fontSize(9).text(assignmentText, left, y, { width: contentWidth });

  if (summary.brokerCounts.length > 0) {
    y += 18;
    const brokerText = summary.brokerCounts.map(([broker, count]) => `${broker}: ${count}`).join("  |  ");
    doc.fillColor("#12221d").font("Helvetica-Bold").fontSize(10).text("Top Brokers", left, y, { width: 160 });
    y += 14;
    doc.fillColor("#4f5f5a").font("Helvetica").fontSize(9).text(brokerText, left, y, { width: contentWidth });
  }

  return y + 28;
}

function drawTableHeader(doc, y) {
  let x = PAGE_MARGIN;
  doc.save();
  doc.rect(PAGE_MARGIN, y, doc.page.width - PAGE_MARGIN * 2, TABLE_HEADER_HEIGHT).fill("#dfe9e5");
  doc.fillColor("#14352f").font("Helvetica-Bold").fontSize(8.5);

  for (const column of TABLE_COLUMNS) {
    doc.text(column.label, x + 4, y + 7, {
      width: column.width - 8,
      align: column.align || "left"
    });
    x += column.width;
  }

  doc.restore();
  return y + TABLE_HEADER_HEIGHT;
}

function drawCellText(doc, text, x, y, width, align = "left", font = "Helvetica", size = 8) {
  doc.font(font).fontSize(size).fillColor("#1f2d29").text(text, x, y, {
    width,
    align,
    lineBreak: false
  });
}

function drawLoadRow(doc, row, rowIndex, y) {
  const pageWidth = doc.page.width - PAGE_MARGIN * 2;
  doc.save();
  if (rowIndex % 2 === 0) {
    doc.rect(PAGE_MARGIN, y, pageWidth, ROW_HEIGHT).fill("#f7faf9");
  }
  doc.moveTo(PAGE_MARGIN, y + ROW_HEIGHT).lineTo(PAGE_MARGIN + pageWidth, y + ROW_HEIGHT).lineWidth(0.5).strokeColor("#e0e8e4").stroke();
  doc.restore();

  const values = {
    load_id: truncateText(row.load_id || "-", 14),
    stage: truncateText(row.stage || "-", 14),
    broker_name: truncateText(row.broker_name || "-", 24),
    pickup: `${truncateText(row.pickup_city || "-", 20)}\n${formatCompactDateTime(row.pickup_datetime)}`,
    delivery: `${truncateText(row.delivery_city || "-", 20)}\n${formatCompactDateTime(row.delivery_datetime)}`,
    driver_name: truncateText(row.driver_name || "-", 16),
    truck_unit: truncateText(row.truck_unit || "-", 8),
    trailer_number: truncateText(row.trailer_number || "-", 10),
    rate: formatMoney(row.rate, row.currency),
    miles: formatMiles(row.miles)
  };

  let x = PAGE_MARGIN;
  for (const column of TABLE_COLUMNS) {
    const value = values[column.key];
    if (column.key === "pickup" || column.key === "delivery") {
      const parts = value.split("\n");
      drawCellText(doc, parts[0], x + 4, y + 6, column.width - 8, "left", "Helvetica-Bold", 8);
      drawCellText(doc, parts[1], x + 4, y + 18, column.width - 8, "left", "Helvetica", 7.5);
    } else {
      drawCellText(doc, value, x + 4, y + 12, column.width - 8, column.align || "left", column.key === "stage" ? "Helvetica-Bold" : "Helvetica", 8);
    }
    x += column.width;
  }

  return y + ROW_HEIGHT;
}

function startTablePage(doc, pageNumber, generatedAt) {
  drawPageFrame(doc, pageNumber, generatedAt);
  return drawTableHeader(doc, PAGE_MARGIN + HEADER_BAND_HEIGHT + 16);
}

function ensureRowSpace(doc, currentY, pageNumberRef, generatedAt) {
  const limit = doc.page.height - PAGE_MARGIN - FOOTER_HEIGHT - 8;
  if (currentY + ROW_HEIGHT <= limit) {
    return currentY;
  }

  doc.addPage({ size: PAGE_SIZE, layout: PAGE_LAYOUT, margin: PAGE_MARGIN, autoFirstPage: false });
  pageNumberRef.value += 1;
  return startTablePage(doc, pageNumberRef.value, generatedAt);
}

export function streamLoadsPdf(res, filters, rows) {
  const generatedAt = new Date();
  const filename = `load-report-${generatedAt.toISOString().slice(0, 10)}.pdf`;
  const summary = buildSummary(rows);

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

  const doc = new PDFDocument({
    margin: PAGE_MARGIN,
    size: PAGE_SIZE,
    layout: PAGE_LAYOUT,
    autoFirstPage: true,
    info: {
      Title: "CarrierLoop Load Report",
      Author: "CarrierLoop TMS"
    }
  });
  doc.pipe(res);

  const pageNumberRef = { value: 1 };
  drawPageFrame(doc, pageNumberRef.value, generatedAt);
  let currentY = drawIntro(doc, filters, summary, generatedAt);
  currentY = drawTableHeader(doc, currentY);

  if (rows.length === 0) {
    doc.fillColor("#4f5f5a").font("Helvetica").fontSize(10).text("No loads matched the selected filters.", PAGE_MARGIN, currentY + 18);
    doc.end();
    return;
  }

  rows.forEach((row, index) => {
    currentY = ensureRowSpace(doc, currentY, pageNumberRef, generatedAt);
    currentY = drawLoadRow(doc, row, index, currentY);
  });

  doc.end();
}

export async function getTruckProfitability(month = null) {
  const params = [];
  if (month) {
    const formattedMonth = month.length === 7 ? `${month}-01` : month;
    params.push(formattedMonth);
  }

  const querySql = `
    WITH revenue_stats AS (
      SELECT 
        COALESCE(t.unit_number, l.assigned_truck::text) AS unit_number,
        DATE_TRUNC('month', l.delivery_datetime) AS month,
        COUNT(l.id) AS load_count,
        SUM(COALESCE(l.miles, 0)) AS total_miles,
        SUM(CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'USD' THEN l.rate ELSE 0 END) AS revenue_usd,
        SUM(CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'CAD' THEN l.rate ELSE 0 END) AS revenue_cad
      FROM loads l
      JOIN trucks t ON (t.id = l.assigned_truck OR t.unit_number = l.assigned_truck::text)
      WHERE l.assigned_truck IS NOT NULL 
        AND l.stage IN ('Delivered', 'invoiced')
        ${month ? `AND DATE_TRUNC('month', l.delivery_datetime) = DATE_TRUNC('month', $1::date)` : ""}
      GROUP BY COALESCE(t.unit_number, l.assigned_truck::text), DATE_TRUNC('month', l.delivery_datetime)
    ),
    driver_pay_stats AS (
      SELECT 
        COALESCE(t.unit_number, l.assigned_truck::text) AS unit_number,
        DATE_TRUNC('month', l.delivery_datetime) AS month,
        SUM(p.driver_pay) AS total_driver_pay
      FROM loads l
      JOIN load_profitability p ON p.load_id = l.id
      JOIN trucks t ON (t.id = l.assigned_truck OR t.unit_number = l.assigned_truck::text)
      WHERE l.assigned_truck IS NOT NULL 
        AND l.stage IN ('Delivered', 'invoiced')
        ${month ? `AND DATE_TRUNC('month', l.delivery_datetime) = DATE_TRUNC('month', $1::date)` : ""}
      GROUP BY COALESCE(t.unit_number, l.assigned_truck::text), DATE_TRUNC('month', l.delivery_datetime)
    ),
    fuel_stats AS (
      SELECT 
        unit_number,
        month,
        SUM(total_fuel) AS total_fuel
      FROM (
        SELECT 
          COALESCE(t.unit_number, ft.unit_number) AS unit_number,
          DATE_TRUNC('month', ft.transaction_date) AS month,
          COALESCE(ft.total_amount, ft.amount + ft.fee, ft.amount) AS total_fuel
        FROM fuel_transactions ft
        LEFT JOIN trucks t ON (t.id = ft.truck_id OR t.unit_number = ft.unit_number)
        ${month ? `WHERE DATE_TRUNC('month', ft.transaction_date) = DATE_TRUNC('month', $1::date)` : ""}
        UNION ALL
        SELECT 
          e.unit_number,
          DATE_TRUNC('month', e.date) AS month,
          e.amount AS total_fuel
        FROM expenses e
        WHERE e.category = 'Fuel'
          ${month ? `AND DATE_TRUNC('month', e.date) = DATE_TRUNC('month', $1::date)` : ""}
      ) combined_fuel
      WHERE unit_number IS NOT NULL AND unit_number != 'Unassigned'
      GROUP BY unit_number, month
    ),
    maintenance_stats AS (
      SELECT 
        unit_number,
        month,
        SUM(amount) AS total_maintenance
      FROM (
        SELECT 
          m.unit_number,
          DATE_TRUNC('month', m.service_date) AS month,
          m.total_amount AS amount
        FROM maintenance_records m
        ${month ? `WHERE DATE_TRUNC('month', m.service_date) = DATE_TRUNC('month', $1::date)` : ""}
        UNION ALL
        SELECT 
          e.unit_number,
          DATE_TRUNC('month', e.date) AS month,
          e.amount
        FROM expenses e
        WHERE e.category IN ('Maintenance', 'Repairs')
          ${month ? `AND DATE_TRUNC('month', e.date) = DATE_TRUNC('month', $1::date)` : ""}
      ) combined
      WHERE unit_number IS NOT NULL AND unit_number != 'Unassigned'
      GROUP BY unit_number, month
    ),
    toll_stats AS (
      SELECT 
        unit_number,
        month,
        SUM(amount_cad) AS total_tolls
      FROM (
        SELECT 
          COALESCE(t4.unit_number, tt.unit_number) AS unit_number,
          DATE_TRUNC('month', tt.toll_date) AS month,
          tt.amount_cad
        FROM toll_transactions tt
        LEFT JOIN trucks t4 ON (t4.id = tt.truck_id OR t4.unit_number = tt.unit_number)
        ${month ? `WHERE DATE_TRUNC('month', tt.toll_date) = DATE_TRUNC('month', $1::date)` : ""}
        UNION ALL
        SELECT 
          e.unit_number,
          DATE_TRUNC('month', e.date) AS month,
          e.amount AS amount_cad
        FROM expenses e
        WHERE e.category = 'Tolls'
          ${month ? `AND DATE_TRUNC('month', e.date) = DATE_TRUNC('month', $1::date)` : ""}
      ) combined_tolls
      WHERE unit_number IS NOT NULL AND unit_number != 'Unassigned'
      GROUP BY unit_number, month
    ),
    all_units_months AS (
      SELECT unit_number, month FROM revenue_stats
      UNION
      SELECT unit_number, month FROM fuel_stats
      UNION
      SELECT unit_number, month FROM maintenance_stats
      UNION
      SELECT unit_number, month FROM toll_stats
    )
    SELECT 
      t.id AS truck_id,
      aum.unit_number,
      aum.month,
      COALESCE(r.revenue_usd, 0)::numeric AS revenue_usd,
      COALESCE(r.revenue_cad, 0)::numeric AS revenue_cad,
      COALESCE(d.total_driver_pay, 0)::numeric AS driver_pay,
      COALESCE(f.total_fuel, 0)::numeric AS fuel,
      COALESCE(m.total_maintenance, 0)::numeric AS maintenance,
      COALESCE(tl.total_tolls, 0)::numeric AS tolls,
      COALESCE(r.load_count, 0)::integer AS load_count,
      COALESCE(r.total_miles, 0)::numeric AS total_miles,
      (COALESCE(r.revenue_usd, 0) + COALESCE(r.revenue_cad, 0) * 0.72)::numeric AS total_revenue,
      (COALESCE(d.total_driver_pay, 0) + COALESCE(f.total_fuel, 0) + COALESCE(m.total_maintenance, 0) + COALESCE(tl.total_tolls, 0))::numeric AS total_expenses,
      (COALESCE(r.revenue_usd, 0) + COALESCE(r.revenue_cad, 0) * 0.72 - COALESCE(d.total_driver_pay, 0) - COALESCE(f.total_fuel, 0) - COALESCE(m.total_maintenance, 0) - COALESCE(tl.total_tolls, 0))::numeric AS net_profit
    FROM all_units_months aum
    LEFT JOIN trucks t ON t.unit_number = aum.unit_number
    LEFT JOIN revenue_stats r ON r.unit_number = aum.unit_number AND r.month = aum.month
    LEFT JOIN driver_pay_stats d ON d.unit_number = aum.unit_number AND d.month = aum.month
    LEFT JOIN fuel_stats f ON f.unit_number = aum.unit_number AND f.month = aum.month
    LEFT JOIN maintenance_stats m ON m.unit_number = aum.unit_number AND m.month = aum.month
    LEFT JOIN toll_stats tl ON tl.unit_number = aum.unit_number AND tl.month = aum.month
    WHERE aum.unit_number IS NOT NULL AND aum.unit_number != 'Unassigned'
    ORDER BY aum.month DESC, aum.unit_number ASC
  `;

  const result = await query(querySql, params);
  return {
    rows: result.rows.map(row => ({
      ...row,
      revenue_usd: Number(row.revenue_usd),
      revenue_cad: Number(row.revenue_cad),
      driver_pay: Number(row.driver_pay),
      fuel: Number(row.fuel),
      maintenance: Number(row.maintenance),
      tolls: Number(row.tolls || 0),
      total_revenue: Number(row.total_revenue),
      total_expenses: Number(row.total_expenses),
      load_count: Number(row.load_count),
      total_miles: Number(row.total_miles),
      net_profit: Number(row.net_profit)
    }))
  };
}


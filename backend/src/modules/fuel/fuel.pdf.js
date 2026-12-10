import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DEFAULT_COMPANY, getStaticLogoInfo } from "../../utils/pdfBranding.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PAGE_MARGIN = 36;
const PAGE_WIDTH = 612; // Letter size
const PAGE_HEIGHT = 792;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2; // 540

const COMPANY = DEFAULT_COMPANY;

const colors = {
  navy: "#1e3a8a",
  indigo: "#312e81",
  primary: "#2563eb",
  black: "#0f172a",
  darkGray: "#334155",
  mediumGray: "#64748b",
  lightGray: "#e2e8f0",
  veryLightGray: "#f8fafc",
  borderLight: "#cbd5e1",
  green: "#15803d",
  greenLight: "#dcfce7",
  amber: "#b45309",
  amberLight: "#fef3c7",
  white: "#ffffff"
};

function drawBox(doc, x, y, width, height, options = {}) {
  doc.save().rect(x, y, width, height);
  if (options.strokeColor === "transparent" || options.fillOnly) {
    doc.fillColor(options.fillColor || colors.white).fill();
  } else {
    doc.lineWidth(options.lineWidth || 0.5)
      .fillAndStroke(options.fillColor || colors.white, options.strokeColor || colors.borderLight);
  }
  doc.restore();
}

function formatDateDisplay(dateStr) {
  if (!dateStr) return "-";
  const s = String(dateStr).slice(0, 10);
  const parts = s.split("-");
  if (parts.length === 3) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mIdx = parseInt(parts[1], 10) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      return `${months[mIdx]} ${parseInt(parts[2], 10)}, ${parts[0]}`;
    }
  }
  return s;
}

function fmtMoney(num) {
  return `$${Number(num || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtQty(num) {
  return Number(num || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function generateFuelUnitPdf(res, { truck = null, unitNumber = null, startDate = null, endDate = null, month = null, rows = [], summary = {}, company = null, logoBuffer = null }, options = {}) {
  const comp = { ...COMPANY, ...(company || options.company || {}) };
  const logoSource = logoBuffer || options.logoBuffer || getStaticLogoInfo().buffer;
  const displayUnit = truck?.unit_number || unitNumber || "All Fleet Units";
  const doc = new PDFDocument({
    size: "letter",
    layout: "portrait",
    margin: PAGE_MARGIN,
    bufferPages: true,
    info: {
      Title: `Fuel Statement - Unit ${displayUnit}`,
      Author: comp.name,
      Subject: "Commercial Fuel Deduction & Activity Schedule"
    }
  });

  doc.pipe(res);

  // Group by Jurisdiction / State-Province for IFTA breakdown
  const jurMap = {};
  let zeroFeeCount = 0;
  let chargedFeeCount = 0;

  rows.forEach(r => {
    const prov = (r.state_province || "Other").toUpperCase().trim();
    if (!jurMap[prov]) {
      jurMap[prov] = { litres: 0, amount: 0, count: 0 };
    }
    jurMap[prov].litres += Number(r.quantity || 0);
    jurMap[prov].amount += Number(r.amount || 0);
    jurMap[prov].count++;

    const fee = Number(r.fee || 0);
    if (fee === 0) zeroFeeCount++;
    else chargedFeeCount++;
  });

  const sortedJurs = Object.entries(jurMap).sort((a, b) => b[1].litres - a[1].litres);

  let y = PAGE_MARGIN;

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. CORPORATE HEADER
  // ═══════════════════════════════════════════════════════════════════════════
  doc.font("Helvetica-Bold").fontSize(16).fillColor(colors.navy).text(comp.name, PAGE_MARGIN, y);
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.darkGray)
    .text(comp.address, PAGE_MARGIN, y + 20)
    .text(comp.city, PAGE_MARGIN, y + 31)
    .text(`Email: ${comp.email}  |  Phone: ${comp.phone}  |  MC: ${comp.mcNo}  |  BN: ${comp.businessNo}`, PAGE_MARGIN, y + 42);

  // Corporate Logo
  if (logoSource) {
    try {
      doc.image(logoSource, PAGE_WIDTH - PAGE_MARGIN - 95, y - 18, { width: 95 });
    } catch (_) {}
  }

  y += 74;

  // Title Banner
  drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 26, { fillColor: colors.navy, strokeColor: colors.navy });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(colors.white)
    .text("FUEL ACTIVITY & DEDUCTION STATEMENT (FEES INCLUDED)", PAGE_MARGIN + 12, y + 8);
  
  const unitLabel = `UNIT: ${displayUnit.toUpperCase()}`;
  doc.text(unitLabel, PAGE_WIDTH - PAGE_MARGIN - 180, y + 8, { width: 170, align: "right" });

  y += 32;

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. UNIT & SUMMARY CARDS
  // ═══════════════════════════════════════════════════════════════════════════
  const colW = (CONTENT_WIDTH - 10) / 2;
  const cardSet = new Set(rows.map(r => r.card_number).filter(Boolean));
  const cardListStr = Array.from(cardSet).join(", ") || "Assigned Driver/Fleet Card";

  // Left card: Vehicle & Card Details
  drawBox(doc, PAGE_MARGIN, y, colW, 60, { fillColor: colors.veryLightGray, strokeColor: colors.borderLight });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.navy).text("VEHICLE & CARD DETAILS", PAGE_MARGIN + 10, y + 7);
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.black).text(`Unit ${displayUnit}`, PAGE_MARGIN + 10, y + 20);
  doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray)
    .text(`Card(s): ${cardListStr}`, PAGE_MARGIN + 10, y + 34, { width: colW - 20, ellipsis: true })
    .text(`VIN / Plate: ${truck?.vin || truck?.plate || "Fleet Vehicle"}`, PAGE_MARGIN + 10, y + 46);

  // Right card: Statement Period & Total Due
  const periodText = (startDate && endDate)
    ? `${formatDateDisplay(startDate)}  to  ${formatDateDisplay(endDate)}`
    : (startDate ? `From ${formatDateDisplay(startDate)}` : (endDate ? `Until ${formatDateDisplay(endDate)}` : (month ? month : "All Recorded Dates")));

  const rightX = PAGE_MARGIN + colW + 10;
  drawBox(doc, rightX, y, colW, 60, { fillColor: colors.veryLightGray, strokeColor: colors.borderLight });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.navy).text("STATEMENT FINANCIAL SUMMARY", rightX + 10, y + 7);
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.darkGray)
    .text(`Period: `, rightX + 10, y + 20, { continued: true }).font("Helvetica-Bold").text(periodText);
  doc.font("Helvetica").text(`Fuel/DEF Net: `, rightX + 10, y + 33, { continued: true }).font("Helvetica-Bold").text(fmtMoney(summary.total_fuel_amount));
  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.green)
    .text(`Total Deduction (CAD): ${fmtMoney(summary.grand_total)}`, rightX + 10, y + 46);

  y += 68;

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. EXECUTIVE KPI STRIP
  // ═══════════════════════════════════════════════════════════════════════════
  const kpiBoxW = (CONTENT_WIDTH - 9) / 4;
  const kpis = [
    { label: "Diesel (ULSD / ULSR)", val: `${fmtQty(summary.ulsd_litres)} L`, sub: fmtMoney(summary.ulsd_amount), border: colors.borderLight },
    { label: "DEF Fluid", val: `${fmtQty(summary.def_litres)} L`, sub: fmtMoney(summary.def_amount), border: colors.borderLight },
    { label: "Network Fees", val: fmtMoney(summary.total_fees), sub: `${zeroFeeCount} free / ${chargedFeeCount} billed`, border: colors.borderLight },
    { label: "TOTAL PAYABLE", val: fmtMoney(summary.grand_total), sub: `${rows.length} total transactions`, color: colors.green, border: colors.green }
  ];

  kpis.forEach((kpi, idx) => {
    const kX = PAGE_MARGIN + idx * (kpiBoxW + 3);
    drawBox(doc, kX, y, kpiBoxW, 42, { fillColor: colors.white, strokeColor: kpi.border });
    doc.font("Helvetica-Bold").fontSize(6.8).fillColor(colors.mediumGray).text(kpi.label.toUpperCase(), kX + 8, y + 6);
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(kpi.color || colors.black).text(kpi.val, kX + 8, y + 17);
    doc.font("Helvetica").fontSize(7).fillColor(colors.darkGray).text(kpi.sub, kX + 8, y + 30);
  });

  y += 48;

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. IFTA JURISDICTION SUMMARY PILLS (If multiple provinces/states)
  // ═══════════════════════════════════════════════════════════════════════════
  if (sortedJurs.length > 0) {
    drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 22, { fillColor: colors.veryLightGray, strokeColor: colors.borderLight });
    doc.font("Helvetica-Bold").fontSize(7).fillColor(colors.navy).text("IFTA JURISDICTION SUMMARY:", PAGE_MARGIN + 8, y + 7);
    
    let jX = PAGE_MARGIN + 125;
    sortedJurs.slice(0, 5).forEach(([jur, d]) => {
      const jurText = `${jur}: ${fmtQty(d.litres)} L (${fmtMoney(d.amount)})`;
      doc.font("Helvetica").fontSize(7).fillColor(colors.darkGray).text(jurText, jX, y + 7);
      jX += doc.widthOfString(jurText) + 14;
    });
    y += 28;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. ITEMIZED TRANSACTION SCHEDULE TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  const cols = [
    { id: "date", label: "Date", width: 56, align: "left" },
    { id: "inv", label: "Invoice #", width: 58, align: "left" },
    { id: "loc", label: "Location & Merchant", width: 140, align: "left" },
    { id: "prov", label: "Prov", width: 26, align: "center" },
    { id: "item", label: "Type", width: 34, align: "center" },
    { id: "qty", label: "Litres", width: 44, align: "right" },
    { id: "price", label: "Price/L", width: 40, align: "right" },
    { id: "amt", label: "Fuel ($)", width: 46, align: "right" },
    { id: "fee", label: "Fee ($)", width: 34, align: "right" },
    { id: "total", label: "Total (CAD)", width: 54, align: "right" }
  ];

  let curX = PAGE_MARGIN + 4;
  const colDefs = cols.map(c => {
    const def = { ...c, x: curX };
    curX += c.width;
    return def;
  });

  const renderTableHeader = (currY) => {
    drawBox(doc, PAGE_MARGIN, currY, CONTENT_WIDTH, 18, { fillColor: colors.navy, strokeColor: colors.navy });
    doc.font("Helvetica-Bold").fontSize(7.2).fillColor(colors.white);
    for (const c of colDefs) {
      doc.text(c.label.toUpperCase(), c.x, currY + 5, { width: c.width - 2, align: c.align });
    }
    return currY + 18;
  };

  const renderRunningHeader = () => {
    doc.save();
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.navy)
      .text(`${comp.name}  •  FUEL STATEMENT  •  UNIT ${displayUnit.toUpperCase()}`, PAGE_MARGIN, PAGE_MARGIN);
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray)
      .text(`Generated: ${new Date().toISOString().slice(0, 10)}`, PAGE_WIDTH - PAGE_MARGIN - 150, PAGE_MARGIN, { width: 150, align: "right" });
    doc.moveTo(PAGE_MARGIN, PAGE_MARGIN + 12).lineTo(PAGE_WIDTH - PAGE_MARGIN, PAGE_MARGIN + 12).lineWidth(0.5).strokeColor(colors.lightGray).stroke();
    doc.restore();
    return PAGE_MARGIN + 18;
  };

  y = renderTableHeader(y);

  // Table Rows
  const rowHeight = 15;
  rows.forEach((r, idx) => {
    if (y + rowHeight > PAGE_HEIGHT - PAGE_MARGIN - 46) {
      doc.addPage();
      y = renderRunningHeader();
      y = renderTableHeader(y);
    }

    const isEven = idx % 2 === 0;
    if (!isEven) {
      drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, rowHeight, { fillColor: colors.veryLightGray, strokeColor: "transparent" });
    }

    doc.font("Helvetica").fontSize(7).fillColor(colors.black);

    // Date
    doc.text(formatDateDisplay(r.transaction_date).replace(", 2026", ""), colDefs[0].x, y + 4, { width: colDefs[0].width - 2, align: colDefs[0].align });
    // Invoice #
    const invStr = String(r.invoice_number || "-");
    doc.text(invStr.length > 9 ? invStr.slice(-8) : invStr, colDefs[1].x, y + 4, { width: colDefs[1].width - 2, align: colDefs[1].align });
    // Location
    const locText = (r.location_name || "Station").trim();
    doc.text(locText, colDefs[2].x, y + 4, { width: colDefs[2].width - 4, align: colDefs[2].align, ellipsis: true });
    // Prov
    doc.text(r.state_province || "-", colDefs[3].x, y + 4, { width: colDefs[3].width - 2, align: colDefs[3].align });
    // Type
    const isDef = r.item_type === "DEFD" || (r.item_type || "").toUpperCase().includes("DEF");
    const itemLabel = isDef ? "DEF" : (r.item_type || "ULSD").toUpperCase();
    doc.font("Helvetica-Bold").fillColor(isDef ? colors.primary : colors.black)
      .text(itemLabel, colDefs[4].x, y + 4, { width: colDefs[4].width - 2, align: colDefs[4].align });
    doc.font("Helvetica").fillColor(colors.black);
    // Litres
    doc.text(Number(r.quantity || 0).toFixed(2), colDefs[5].x, y + 4, { width: colDefs[5].width - 2, align: colDefs[5].align });
    // Price/L
    doc.text(`$${Number(r.unit_price || 0).toFixed(3)}`, colDefs[6].x, y + 4, { width: colDefs[6].width - 2, align: colDefs[6].align });
    // Fuel ($)
    doc.text(`$${Number(r.amount || 0).toFixed(2)}`, colDefs[7].x, y + 4, { width: colDefs[7].width - 2, align: colDefs[7].align });
    // Fee ($)
    const feeVal = Number(r.fee || 0);
    doc.fillColor(feeVal > 0 ? colors.amber : colors.mediumGray)
      .text(feeVal > 0 ? `$${feeVal.toFixed(2)}` : "$0.00", colDefs[8].x, y + 4, { width: colDefs[8].width - 2, align: colDefs[8].align });
    doc.fillColor(colors.black);
    // Total ($)
    const lineTotal = Number(r.total_amount || (Number(r.amount || 0) + Number(r.fee || 0))).toFixed(2);
    doc.font("Helvetica-Bold").text(`$${lineTotal}`, colDefs[9].x, y + 4, { width: colDefs[9].width - 2, align: colDefs[9].align });

    y += rowHeight;
  });

  // Totals Row
  if (y + 24 > PAGE_HEIGHT - PAGE_MARGIN - 42) {
    doc.addPage();
    y = renderRunningHeader();
  }

  drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: colors.veryLightGray, strokeColor: colors.navy, lineWidth: 1 });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.navy);
  doc.text(`TOTALS (${rows.length} transactions, ${fmtQty(summary.total_litres)} Litres)`, PAGE_MARGIN + 8, y + 6, {
    width: colDefs[7].x - (PAGE_MARGIN + 12),
    ellipsis: true
  });

  doc.fillColor(colors.black).text(fmtMoney(summary.total_fuel_amount), colDefs[7].x, y + 6, { width: colDefs[7].width - 2, align: "right" });
  doc.fillColor(colors.darkGray).text(fmtMoney(summary.total_fees), colDefs[8].x, y + 6, { width: colDefs[8].width - 2, align: "right" });
  doc.fillColor(colors.green).text(fmtMoney(summary.grand_total), colDefs[9].x, y + 6, { width: colDefs[9].width - 2, align: "right" });

  y += 28;

  // Authorization / Notes Footer Box
  if (y + 42 <= PAGE_HEIGHT - PAGE_MARGIN - 20) {
    drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 38, { fillColor: colors.white, strokeColor: colors.borderLight });
    doc.font("Helvetica").fontSize(7.2).fillColor(colors.mediumGray)
      .text("Notes: All fuel, DEF, and transaction surcharge amounts compiled directly from commercial fleet billing. Amounts in CAD.", PAGE_MARGIN + 10, y + 6)
      .text("Fleet Manager / Dispatch: _________________________________    Driver / Carrier: _________________________________", PAGE_MARGIN + 10, y + 21);
  }

  // Running Page Numbering
  const totalPages = doc.bufferedPageRange().count;
  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(i);
    const oldBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray)
      .text(`${comp.name}  •  Fuel Statement  •  Page ${i + 1} of ${totalPages}`, PAGE_MARGIN, PAGE_HEIGHT - 22, {
        width: CONTENT_WIDTH,
        align: "center",
        lineBreak: false
      });
    doc.page.margins.bottom = oldBottom;
  }

  doc.end();
}

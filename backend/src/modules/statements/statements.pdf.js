import PDFDocument from "pdfkit";
import { query } from "../../db/pool.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getStatementById, getOwnerOpStatementById } from "./statements.service.js";
import { DEFAULT_COMPANY, resolveOrganizationBranding, getStaticLogoInfo } from "../../utils/pdfBranding.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PAGE_MARGIN = 40;
const PAGE_WIDTH = 612; // Letter size
const PAGE_HEIGHT = 792;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

// Company Info
const COMPANY = DEFAULT_COMPANY;

/**
 * Generate a Driver Settlement Statement PDF and pipe it to the response
 * @param {Object} res - Express response object
 * @param {Object} data - Statement details including trips list
 */
export function generateStatementPdf(res, data, options = {}) {
  const comp = { ...COMPANY, ...(options.company || {}) };
  const logoSource = options.logoBuffer || getStaticLogoInfo().buffer;
  const doc = new PDFDocument({
    size: "letter",
    layout: "portrait",
    margin: PAGE_MARGIN,
    info: {
      Title: `Settlement Statement ${data.statement_number}`,
      Author: comp.name
    }
  });

  doc.pipe(res);

  // Colors
  const colors = {
    indigo: "#4f46e5",
    darkBlue: "#1a1a6c",
    black: "#1e293b",
    darkGray: "#475569",
    mediumGray: "#64748b",
    lightGray: "#e2e8f0",
    veryLightGray: "#f8fafc",
    green: "#16a34a",
    red: "#dc2626",
    white: "#ffffff"
  };

  const drawLine = (x1, y1, x2, y2, color = colors.black, width = 1) => {
    doc.save()
      .moveTo(x1, y1)
      .lineTo(x2, y2)
      .lineWidth(width)
      .strokeColor(color)
      .stroke()
      .restore();
  };

  const drawBox = (x, y, width, height, options = {}) => {
    doc.save()
      .rect(x, y, width, height)
      .lineWidth(options.lineWidth || 0.5)
      .strokeColor(options.strokeColor || colors.black)
      .fill(options.fillColor || colors.white)
      .fillAndStroke(options.fillColor || colors.white, options.strokeColor || colors.black)
      .restore();
  };

  const formatCurrency = (amount) => {
    return `$${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (date) => {
    if (!date) return "-";
    const d = new Date(date);
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  let y = PAGE_MARGIN;

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. HEADER SECTION
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Left: Company Info
  doc.font("Helvetica-Bold")
    .fontSize(16)
    .fillColor(colors.indigo)
    .text(comp.name, PAGE_MARGIN, y);
  
  doc.font("Helvetica")
    .fontSize(8.5)
    .fillColor(colors.darkGray)
    .text(comp.address, PAGE_MARGIN, y + 20)
    .text(comp.city, PAGE_MARGIN, y + 31)
    .text(`Email: ${comp.email}`, PAGE_MARGIN, y + 42)
    .text(`Phone: ${comp.phone}`, PAGE_MARGIN, y + 53);

  // Right: Statement Logo
  if (logoSource) {
    try {
      doc.image(logoSource, PAGE_WIDTH - PAGE_MARGIN - 95, y - 18, { width: 95 });
    } catch {}
  }

  // Draw Statement Title banner
  y += 74;
  drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 26, { fillColor: colors.indigo, strokeColor: colors.indigo });
  doc.font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(colors.white)
    .text("DRIVER PAY SETTLEMENT STATEMENT", PAGE_MARGIN + 10, y + 8);
  
  doc.text(data.statement_number, PAGE_WIDTH - PAGE_MARGIN - 100, y + 8, { width: 90, align: "right" });

  y += 34;

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. DRIVER & PERIOD DETAILS
  // ═══════════════════════════════════════════════════════════════════════════
  const detailsWidth = CONTENT_WIDTH / 2 - 5;
  drawBox(PAGE_MARGIN, y, detailsWidth, 65, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.indigo).text("DRIVER DETAILS", PAGE_MARGIN + 10, y + 8);
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(colors.black).text(data.driver_name, PAGE_MARGIN + 10, y + 22);
  
  // Fetch driver truck unit from first trip if available
  let truckUnit = "-";
  if (data.trips && data.trips.length > 0) {
    truckUnit = data.trips[0].truck_number || data.trips[0].truck_id || "-";
  }
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.darkGray).text(`Truck / Unit: ${truckUnit}`, PAGE_MARGIN + 10, y + 36);
  doc.text(`Tax No / Business No: ${COMPANY.businessNo}`, PAGE_MARGIN + 10, y + 48);

  const periodX = PAGE_MARGIN + detailsWidth + 10;
  drawBox(periodX, y, detailsWidth, 65, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.indigo).text("STATEMENT PERIOD", periodX + 10, y + 8);
  doc.font("Helvetica").fontSize(9.5).fillColor(colors.black);
  
  const periodText = `${formatDate(data.start_date)}   to   ${formatDate(data.end_date)}`;
  doc.text(periodText, periodX + 10, y + 22);
  
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.darkGray);
  doc.text(`Statement Date: ${formatDate(data.created_at)}`, periodX + 10, y + 38);
  doc.text(`Status: ${(data.status || "DRAFT").toUpperCase()}`, periodX + 10, y + 50);

  y += 75;

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. TRIPS BREAKDOWN TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(colors.indigo).text("COMPLETED TRIPS DETAIL", PAGE_MARGIN, y);
  y += 14;

  // Table Headers
  const colWidths = {
    internalLoad: 65,
    pickup: 70,
    delivery: 70,
    loaded: 48,
    empty: 42,
    rate: 44,
    flat: 44,
    acc: 48,
    ded: 48,
    net: 53
  };

  drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: colors.indigo, strokeColor: colors.indigo });
  doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.white);
  
  let curX = PAGE_MARGIN + 5;
  doc.text("Load #", curX, y + 6); curX += colWidths.internalLoad;
  doc.text("Pickup", curX, y + 6); curX += colWidths.pickup;
  doc.text("Delivery", curX, y + 6); curX += colWidths.delivery;
  doc.text("Loaded Mi", curX, y + 6); curX += colWidths.loaded;
  doc.text("Empty Mi", curX, y + 6); curX += colWidths.empty;
  doc.text("Rate/Mi", curX, y + 6); curX += colWidths.rate;
  doc.text("Flat Rate", curX, y + 6); curX += colWidths.flat;
  doc.text("Accessorial", curX, y + 6); curX += colWidths.acc;
  doc.text("Deduction", curX, y + 6); curX += colWidths.ded;
  doc.text("Net Pay", curX, y + 6, { align: "right", width: colWidths.net - 10 });

  y += 20;

  // Render Trip rows
  let rowColor = colors.white;
  let totalLoadedMiles = 0;
  let totalEmptyMiles = 0;
  let totalAccessorials = 0;
  let totalDeductions = 0;
  let totalTripsPay = 0;

  if (data.trips && data.trips.length > 0) {
    data.trips.forEach((trip, idx) => {
      // Toggle row background color
      rowColor = idx % 2 === 0 ? colors.veryLightGray : colors.white;
      drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: rowColor, strokeColor: colors.lightGray });
      
      doc.font("Helvetica").fontSize(7.5).fillColor(colors.black);
      
      const loaded = trip.adjusted_loaded_miles !== null ? Number(trip.adjusted_loaded_miles) : Number(trip.loaded_miles || 0);
      const empty = trip.adjusted_empty_miles !== null ? Number(trip.adjusted_empty_miles) : Number(trip.empty_miles || 0);
      const rate = trip.adjusted_mileage_rate !== null ? Number(trip.adjusted_mileage_rate) : Number(trip.mileage_rate || 0);
      const flat = trip.adjusted_flat_rate !== null ? Number(trip.adjusted_flat_rate) : Number(trip.flat_rate || 0);
      const acc = trip.adjusted_accessorials !== null ? Number(trip.adjusted_accessorials) : Number(trip.accessorials_pay || 0);
      const ded = trip.adjusted_deductions !== null ? Number(trip.adjusted_deductions) : Number(trip.deductions_amount || 0);
      const netPay = Number(trip.net_pay || 0);

      totalLoadedMiles += loaded;
      totalEmptyMiles += empty;
      totalAccessorials += acc;
      totalDeductions += ded;
      totalTripsPay += netPay;

      let curX = PAGE_MARGIN + 5;
      doc.text(trip.internal_load_number || trip.load_number || "-", curX, y + 6); curX += colWidths.internalLoad;
      doc.text(trip.pickup_city || "-", curX, y + 6); curX += colWidths.pickup;
      doc.text(trip.delivery_city || "-", curX, y + 6); curX += colWidths.delivery;
      doc.text(`${loaded} mi`, curX, y + 6); curX += colWidths.loaded;
      doc.text(`${empty} mi`, curX, y + 6); curX += colWidths.empty;
      doc.text(flat > 0 ? "-" : `$${rate.toFixed(2)}`, curX, y + 6); curX += colWidths.rate;
      doc.text(flat > 0 ? `$${flat.toFixed(2)}` : "-", curX, y + 6); curX += colWidths.flat;
      doc.text(`+$${acc.toFixed(2)}`, curX, y + 6); curX += colWidths.acc;
      doc.text(`-$${ded.toFixed(2)}`, curX, y + 6); curX += colWidths.ded;
      doc.font("Helvetica-Bold").text(formatCurrency(netPay), curX, y + 6, { align: "right", width: colWidths.net - 10 });

      y += 20;

      // Handle page overflow checking
      if (y > PAGE_HEIGHT - PAGE_MARGIN - 150) {
        doc.addPage();
        y = PAGE_MARGIN;
      }
    });
  } else {
    drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: colors.white, strokeColor: colors.lightGray });
    doc.font("Helvetica").fontSize(8).fillColor(colors.mediumGray).text("No trip details loaded for this statement.", PAGE_MARGIN + 10, y + 6);
    y += 20;
  }

  // Draw Trips Totals Row
  drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: colors.lightGray, strokeColor: colors.lightGray });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.black);
  
  let totalsX = PAGE_MARGIN + 5;
  doc.text("Trips Total", totalsX, y + 6); totalsX += colWidths.internalLoad;
  doc.text("", totalsX, y + 6); totalsX += colWidths.pickup;
  doc.text("", totalsX, y + 6); totalsX += colWidths.delivery;
  doc.text(`${totalLoadedMiles} mi`, totalsX, y + 6); totalsX += colWidths.loaded;
  doc.text(`${totalEmptyMiles} mi`, totalsX, y + 6); totalsX += colWidths.empty;
  doc.text("", totalsX, y + 6); totalsX += colWidths.rate;
  doc.text("", totalsX, y + 6); totalsX += colWidths.flat;
  doc.text(`+$${totalAccessorials.toFixed(2)}`, totalsX, y + 6); totalsX += colWidths.acc;
  doc.text(`-$${totalDeductions.toFixed(2)}`, totalsX, y + 6); totalsX += colWidths.ded;
  doc.text(formatCurrency(totalTripsPay), totalsX, y + 6, { align: "right", width: colWidths.net - 10 });

  y += 30;

  // Handle page overflow checking
  if (y > PAGE_HEIGHT - PAGE_MARGIN - 160) {
    doc.addPage();
    y = PAGE_MARGIN;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. ADDITIONS & DEDUCTIONS DETAIL SECTION
  // ═══════════════════════════════════════════════════════════════════════════
  const midColWidth = CONTENT_WIDTH / 2 - 10;

  // Left Column: Additions
  let additionsY = y;
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(colors.indigo).text("ADDITIONS / ADJUSTMENTS", PAGE_MARGIN, additionsY);
  additionsY += 14;

  drawBox(PAGE_MARGIN, additionsY, midColWidth, 18, { fillColor: colors.indigo, strokeColor: colors.indigo });
  doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.white);
  doc.text("Description", PAGE_MARGIN + 10, additionsY + 5);
  doc.text("Amount", PAGE_MARGIN + midColWidth - 60, additionsY + 5, { align: "right", width: 50 });
  additionsY += 18;

  let totalAdditions = 0;
  if (data.additions && data.additions.length > 0) {
    data.additions.forEach((add, idx) => {
      rowColor = idx % 2 === 0 ? colors.veryLightGray : colors.white;
      drawBox(PAGE_MARGIN, additionsY, midColWidth, 18, { fillColor: rowColor, strokeColor: colors.lightGray });
      
      doc.font("Helvetica").fontSize(7.5).fillColor(colors.black);
      doc.text(`${add.type}: ${add.description || ""}`, PAGE_MARGIN + 10, additionsY + 5, { width: midColWidth - 80 });
      doc.font("Helvetica-Bold").fillColor(colors.green).text(`+$${Number(add.amount).toFixed(2)}`, PAGE_MARGIN + midColWidth - 60, additionsY + 5, { align: "right", width: 50 });
      
      totalAdditions += Number(add.amount);
      additionsY += 18;
    });
  } else {
    drawBox(PAGE_MARGIN, additionsY, midColWidth, 18, { fillColor: colors.white, strokeColor: colors.lightGray });
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray).text("No custom statement additions.", PAGE_MARGIN + 10, additionsY + 5);
    additionsY += 18;
  }

  // Right Column: Deductions
  let deductionsY = y;
  const dedX = PAGE_MARGIN + midColWidth + 20;
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(colors.indigo).text("DEDUCTIONS / ADVANCES", dedX, deductionsY);
  deductionsY += 14;

  drawBox(dedX, deductionsY, midColWidth, 18, { fillColor: colors.indigo, strokeColor: colors.indigo });
  doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.white);
  doc.text("Description", dedX + 10, deductionsY + 5);
  doc.text("Amount", dedX + midColWidth - 60, deductionsY + 5, { align: "right", width: 50 });
  deductionsY += 18;

  let totalStatementDeductions = 0;
  if (data.deductions && data.deductions.length > 0) {
    data.deductions.forEach((ded, idx) => {
      rowColor = idx % 2 === 0 ? colors.veryLightGray : colors.white;
      drawBox(dedX, deductionsY, midColWidth, 18, { fillColor: rowColor, strokeColor: colors.lightGray });
      
      doc.font("Helvetica").fontSize(7.5).fillColor(colors.black);
      doc.text(ded.description || "Deduction", dedX + 10, deductionsY + 5, { width: midColWidth - 80 });
      doc.font("Helvetica-Bold").fillColor(colors.red).text(`-$${Number(ded.amount).toFixed(2)}`, dedX + midColWidth - 60, deductionsY + 5, { align: "right", width: 50 });
      
      totalStatementDeductions += Number(ded.amount);
      deductionsY += 18;
    });
  } else {
    drawBox(dedX, deductionsY, midColWidth, 18, { fillColor: colors.white, strokeColor: colors.lightGray });
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray).text("No custom statement deductions.", dedX + 10, deductionsY + 5);
    deductionsY += 18;
  }

  y = Math.max(additionsY, deductionsY) + 15;

  // Handle page overflow checking
  if (y > PAGE_HEIGHT - PAGE_MARGIN - 130) {
    doc.addPage();
    y = PAGE_MARGIN;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. SUMMARY BLOCK ( aligned right )
  // ═══════════════════════════════════════════════════════════════════════════
  const summaryWidth = 240;
  const summaryX = PAGE_WIDTH - PAGE_MARGIN - summaryWidth;

  drawBox(summaryX, y, summaryWidth, 90, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });
  
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.darkGray);
  
  const sumLines = [
    { label: "Gross Trips Earnings:", val: totalTripsPay + totalDeductions, bold: false },
    { label: "Statement Additions:", val: totalAdditions, bold: false },
    { label: "Statement Deductions:", val: -(totalDeductions + totalStatementDeductions), bold: false, color: colors.red },
    { label: `HST (${Number(data.hst_rate).toFixed(1)}%):`, val: Number(data.hst_amount), bold: false }
  ];

  let sumY = y + 8;
  sumLines.forEach(line => {
    doc.font(line.bold ? "Helvetica-Bold" : "Helvetica").fillColor(line.color || colors.darkGray);
    doc.text(line.label, summaryX + 10, sumY);
    doc.text(formatCurrency(line.val), summaryX + summaryWidth - 110, sumY, { align: "right", width: 100 });
    sumY += 13;
  });

  // Net Settlement Pay block
  drawLine(summaryX, sumY, summaryX + summaryWidth, sumY, colors.lightGray, 1);
  sumY += 5;
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.indigo);
  doc.text("NET SETTLEMENT:", summaryX + 10, sumY);
  doc.fillColor(colors.green).text(formatCurrency(data.net_pay), summaryX + summaryWidth - 110, sumY, { align: "right", width: 100 });

  // Notes area if present
  if (data.notes) {
    y += 105;
    if (y > PAGE_HEIGHT - PAGE_MARGIN - 60) {
      doc.addPage();
      y = PAGE_MARGIN;
    }
    drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 45, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.indigo).text("STATEMENT NOTES:", PAGE_MARGIN + 10, y + 8);
    doc.font("Helvetica").fontSize(8).fillColor(colors.black).text(data.notes, PAGE_MARGIN + 10, y + 20, { width: CONTENT_WIDTH - 20 });
  }

  // Footer: Signatures
  y += 75;
  if (y > PAGE_HEIGHT - PAGE_MARGIN - 40) {
    doc.addPage();
    y = PAGE_MARGIN + 40;
  }
  
  drawLine(PAGE_MARGIN, y, PAGE_MARGIN + 180, y, colors.mediumGray, 0.5);
  doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray).text("Dispatcher Signature", PAGE_MARGIN, y + 5);

  drawLine(PAGE_WIDTH - PAGE_MARGIN - 180, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.mediumGray, 0.5);
  doc.text("Driver Signature / Acceptance", PAGE_WIDTH - PAGE_MARGIN - 180, y + 5, { width: 180, align: "right" });

  doc.end();
}

/**
 * Fetch statement from DB and stream PDF output directly
 * @param {number} statementId 
 * @param {Object} res 
 */
export async function generateStatementPdfFromDb(statementId, organizationId, res) {
  if (!res && typeof organizationId === "object") {
    res = organizationId;
    organizationId = null;
  }
  const statement = await getStatementById(statementId);
  if (!statement) {
    throw new Error("Pay statement not found");
  }
  const branding = await resolveOrganizationBranding(organizationId || statement.organization_id);
  generateStatementPdf(res, statement, { company: branding, logoBuffer: branding.logoBuffer });
}

/**
 * Generate an Owner-Operator Settlement Statement PDF and pipe to response
 * @param {Object} res - Express response object
 * @param {Object} data - Owner-Op Statement details
 */
export function generateOwnerOpStatementPdf(res, data, options = {}) {
  const comp = { ...COMPANY, ...(options.company || {}) };
  const logoSource = options.logoBuffer || getStaticLogoInfo().buffer;
  const doc = new PDFDocument({
    size: "letter",
    layout: "portrait",
    margin: PAGE_MARGIN,
    bufferPages: true,
    info: {
      Title: `Owner-Operator Settlement ${data.statement_number || ""}`,
      Author: comp.name
    }
  });

  doc.pipe(res);

  // Colors
  const colors = {
    indigo: "#4f46e5",
    darkBlue: "#1a1a6c",
    black: "#1e293b",
    darkGray: "#475569",
    mediumGray: "#64748b",
    lightGray: "#e2e8f0",
    veryLightGray: "#f8fafc",
    green: "#16a34a",
    red: "#dc2626",
    white: "#ffffff"
  };

  const drawLine = (x1, y1, x2, y2, color = colors.black, width = 1) => {
    doc.save()
      .moveTo(x1, y1)
      .lineTo(x2, y2)
      .lineWidth(width)
      .strokeColor(color)
      .stroke()
      .restore();
  };

  const drawBox = (x, y, width, height, options = {}) => {
    doc.save()
      .rect(x, y, width, height)
      .lineWidth(options.lineWidth || 0.5)
      .strokeColor(options.strokeColor || colors.black)
      .fill(options.fillColor || colors.white)
      .fillAndStroke(options.fillColor || colors.white, options.strokeColor || colors.black)
      .restore();
  };

  const formatCurrency = (amount) => {
    return `$${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (date) => {
    if (!date) return "-";
    const d = new Date(date);
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  let y = PAGE_MARGIN;

  // Header: Left Company Info
  doc.font("Helvetica-Bold")
    .fontSize(16)
    .fillColor(colors.indigo)
    .text(comp.name, PAGE_MARGIN, y);

  doc.font("Helvetica")
    .fontSize(8.5)
    .fillColor(colors.darkGray)
    .text(comp.address, PAGE_MARGIN, y + 20)
    .text(comp.city, PAGE_MARGIN, y + 31)
    .text(`Email: ${comp.email}`, PAGE_MARGIN, y + 42)
    .text(`Phone: ${comp.phone}`, PAGE_MARGIN, y + 53);

  // Header: Right Logo
  if (logoSource) {
    try {
      doc.image(logoSource, PAGE_WIDTH - PAGE_MARGIN - 95, y - 18, { width: 95 });
    } catch {}
  }

  // Draw Statement Title banner
  y += 74;
  drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 26, { fillColor: colors.indigo, strokeColor: colors.indigo });
  doc.font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(colors.white)
    .text("OWNER-OPERATOR SETTLEMENT REPORT", PAGE_MARGIN + 10, y + 8);
  doc.text(data.statement_number || "", PAGE_WIDTH - PAGE_MARGIN - 130, y + 8, { width: 120, align: "right" });

  y += 34;

  // Payee & Statement Details side-by-side
  const detailsWidth = CONTENT_WIDTH / 2 - 5;
  drawBox(PAGE_MARGIN, y, detailsWidth, 68, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.indigo).text("PAYEE INFORMATION", PAGE_MARGIN + 10, y + 8);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.black).text(data.pay_to || "-", PAGE_MARGIN + 10, y + 22, { width: detailsWidth - 20 });
  doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray)
    .text(data.address || "-", PAGE_MARGIN + 10, y + 35, { width: detailsWidth - 20 })
    .text(`Email: ${data.email || "-"}   Phone: ${data.phone || "-"}`, PAGE_MARGIN + 10, y + 51, { width: detailsWidth - 20 });

  const periodX = PAGE_MARGIN + detailsWidth + 10;
  drawBox(periodX, y, detailsWidth, 68, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.indigo).text("STATEMENT INFO", periodX + 10, y + 8);
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.black);
  doc.text(`Period: ${formatDate(data.start_date)}  to  ${formatDate(data.end_date)}`, periodX + 10, y + 22);
  doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray);
  doc.text(`Truck #: ${data.truck_number || "-"}`, periodX + 10, y + 36);
  if (data.usd_rate) {
    doc.text(`Exchange Rate: ${Number(data.usd_rate).toFixed(4)}`, periodX + 120, y + 36);
  }
  doc.text(`Date: ${formatDate(data.created_at)}`, periodX + 10, y + 50);
  doc.text(`Status: ${(data.status || "DRAFT").toUpperCase()}`, periodX + 120, y + 50);

  y += 78;

  // Table Configuration
  const colWidths = {
    date: 65,
    route: 245,
    rate: 65,
    currency: 50,
    amount: 107
  };

  const drawTableHeader = (curY) => {
    drawBox(PAGE_MARGIN, curY, CONTENT_WIDTH, 20, { fillColor: colors.indigo, strokeColor: colors.indigo });
    doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.white);
    let x = PAGE_MARGIN + 8;
    doc.text("Date", x, curY + 6); x += colWidths.date;
    doc.text("Description / Route", x, curY + 6); x += colWidths.route;
    doc.text("Rate", x, curY + 6, { width: colWidths.rate - 8, align: "right" }); x += colWidths.rate;
    doc.text("Currency", x, curY + 6, { width: colWidths.currency, align: "center" }); x += colWidths.currency;
    doc.text("Amount (CAD)", x, curY + 6, { width: colWidths.amount - 14, align: "right" });
  };

  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(colors.indigo).text("LOADS & REVENUE BREAKDOWN", PAGE_MARGIN, y);
  y += 14;

  drawTableHeader(y);
  y += 20;

  // Render Loads
  const loads = Array.isArray(data.loads) ? data.loads : [];
  loads.forEach((load, idx) => {
    const rowColor = idx % 2 === 0 ? colors.veryLightGray : colors.white;
    drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: rowColor, strokeColor: colors.lightGray });

    const rate = Number(load.adjusted_rate ?? load.rate) || 0;
    const usdRate = Number(data.usd_rate) || 1.35;
    const currency = load.currency || "CAD";
    const cadAmount = currency === "USD" ? rate * usdRate : rate;
    const loadDate = formatDate(load.pickup_date || load.pickup_datetime);
    let routeDesc = load.route || "";
    if (!routeDesc && (load.pickup_city || load.delivery_city)) {
      routeDesc = `${load.pickup_city || ""} to ${load.delivery_city || ""}`.trim();
    }
    const loadRef = load.internal_load_number ? ` (RE${load.internal_load_number})` : "";
    const fullDesc = `${routeDesc}${loadRef}`;

    doc.font("Helvetica").fontSize(7.5).fillColor(colors.black);
    let x = PAGE_MARGIN + 8;
    doc.text(loadDate, x, y + 6); x += colWidths.date;
    doc.text(fullDesc, x, y + 6, { width: colWidths.route - 10, ellipsis: true }); x += colWidths.route;
    doc.text(rate.toFixed(2), x, y + 6, { width: colWidths.rate - 8, align: "right" }); x += colWidths.rate;
    doc.text(currency, x, y + 6, { width: colWidths.currency, align: "center" }); x += colWidths.currency;
    doc.font("Helvetica-Bold").text(formatCurrency(cadAmount), x, y + 6, { width: colWidths.amount - 14, align: "right" });

    y += 20;

    // Check pagination
    if (y > PAGE_HEIGHT - PAGE_MARGIN - 130) {
      doc.addPage();
      y = PAGE_MARGIN;
      drawTableHeader(y);
      y += 20;
    }
  });

  if (loads.length === 0) {
    drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: colors.white, strokeColor: colors.lightGray });
    doc.font("Helvetica").fontSize(8).fillColor(colors.mediumGray).text("No loads recorded for this statement.", PAGE_MARGIN + 10, y + 6);
    y += 20;
  }

  // Summary Card Calculation & Placement
  const deductions = Array.isArray(data.deductions) ? data.deductions.filter(d => Number(d.amount) !== 0) : [];
  const additions = Array.isArray(data.additions) ? data.additions.filter(a => Number(a.amount) !== 0) : [];
  const summaryLineCount = 3 + deductions.length + additions.length;
  const summaryBoxHeight = summaryLineCount * 17 + 24;

  y += 15;
  if (y + summaryBoxHeight > PAGE_HEIGHT - PAGE_MARGIN - 50) {
    doc.addPage();
    y = PAGE_MARGIN + 10;
  }

  const summaryWidth = 270;
  const summaryX = PAGE_WIDTH - PAGE_MARGIN - summaryWidth;

  drawBox(summaryX, y, summaryWidth, summaryBoxHeight, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });

  let sumY = y + 8;
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.black);
  doc.text("Gross Revenue (CAD):", summaryX + 10, sumY);
  doc.font("Helvetica-Bold").text(formatCurrency(data.gross_cad), summaryX + summaryWidth - 110, sumY, { align: "right", width: 100 });

  sumY += 17;
  const dispatchRate = data.dispatch_rate || 0;
  doc.font("Helvetica").fillColor(colors.black);
  doc.text(`Dispatch Fee (${dispatchRate}%):`, summaryX + 10, sumY);
  doc.font("Helvetica-Bold").fillColor(colors.red).text(`-${formatCurrency(data.dispatch_fee)}`, summaryX + summaryWidth - 110, sumY, { align: "right", width: 100 });

  // Deductions
  deductions.forEach(d => {
    sumY += 17;
    const isNeg = Number(d.amount) < 0;
    const amt = Math.abs(Number(d.amount));
    doc.font("Helvetica").fillColor(colors.black).text(d.remark || "Deduction", summaryX + 10, sumY, { width: 140, ellipsis: true });
    doc.font("Helvetica-Bold").fillColor(isNeg ? colors.green : colors.red)
      .text(`${isNeg ? "+" : "-"}${formatCurrency(amt)}`, summaryX + summaryWidth - 110, sumY, { align: "right", width: 100 });
  });

  // Additions
  additions.forEach(a => {
    sumY += 17;
    const amt = Number(a.amount);
    doc.font("Helvetica").fillColor(colors.black).text(a.remark || "Reimbursement", summaryX + 10, sumY, { width: 140, ellipsis: true });
    doc.font("Helvetica-Bold").fillColor(colors.green)
      .text(`+${formatCurrency(amt)}`, summaryX + summaryWidth - 110, sumY, { align: "right", width: 100 });
  });

  // Divider before Net
  sumY += 14;
  drawLine(summaryX + 10, sumY, summaryX + summaryWidth - 10, sumY, colors.darkGray, 1);
  sumY += 6;

  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.indigo);
  doc.text("NET PAYABLE:", summaryX + 10, sumY);
  doc.fillColor(colors.green).text(formatCurrency(data.net_pay), summaryX + summaryWidth - 110, sumY, { align: "right", width: 100 });

  // Notes if present
  if (data.notes) {
    y = Math.max(y + summaryBoxHeight + 15, y + 15);
    if (y > PAGE_HEIGHT - PAGE_MARGIN - 60) {
      doc.addPage();
      y = PAGE_MARGIN;
    }
    drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 40, { strokeColor: colors.lightGray, fillColor: colors.veryLightGray });
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.indigo).text("STATEMENT NOTES:", PAGE_MARGIN + 10, y + 6);
    doc.font("Helvetica").fontSize(8).fillColor(colors.black).text(data.notes, PAGE_MARGIN + 10, y + 18, { width: CONTENT_WIDTH - 20 });
    y += 45;
  } else {
    y += summaryBoxHeight + 15;
  }

  // Footer: Discrepancy & Signatures
  if (y > PAGE_HEIGHT - PAGE_MARGIN - 55) {
    doc.addPage();
    y = PAGE_MARGIN + 20;
  } else {
    y += 10;
  }

  doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray)
    .text(`Thank you for your business. For any discrepancies, please contact ${comp.name} within 48 hours.`, PAGE_MARGIN, y, { width: CONTENT_WIDTH, align: "center" });

  y += 25;
  drawLine(PAGE_MARGIN, y, PAGE_MARGIN + 180, y, colors.mediumGray, 0.5);
  doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray).text("Authorized Signature", PAGE_MARGIN, y + 4);

  drawLine(PAGE_WIDTH - PAGE_MARGIN - 180, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.mediumGray, 0.5);
  doc.text("Owner-Operator Acceptance", PAGE_WIDTH - PAGE_MARGIN - 180, y + 4, { width: 180, align: "right" });

  // Add Page Numbers
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i);
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray)
      .text(`Page ${i + 1} of ${pages.count}`, PAGE_MARGIN, PAGE_HEIGHT - PAGE_MARGIN + 15, { width: CONTENT_WIDTH, align: "center" });
  }

  doc.end();
}

/**
 * Fetch owner-op statement from DB and stream PDF output directly
 * @param {number} statementId
 * @param {number} organizationId
 * @param {Object} res
 */
export async function generateOwnerOpStatementPdfFromDb(statementId, organizationId, res) {
  const statement = await getOwnerOpStatementById(statementId, organizationId);
  if (!statement) {
    throw new Error("Owner-operator statement not found");
  }
  const branding = await resolveOrganizationBranding(organizationId || statement.organization_id);
  generateOwnerOpStatementPdf(res, statement, { company: branding, logoBuffer: branding.logoBuffer });
}

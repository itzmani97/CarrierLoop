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

export function generateTollsUnitPdf(res, { truck = null, startDate = null, endDate = null, month = null, rows = [], summary = {}, company = null, logoBuffer = null }, options = {}) {
  const comp = { ...COMPANY, ...(company || options.company || {}) };
  const logoSource = logoBuffer || options.logoBuffer || getStaticLogoInfo().buffer;
  const displayUnit = truck?.unit_number || "All Fleet Units";
  const doc = new PDFDocument({
    size: "letter",
    layout: "portrait",
    margin: PAGE_MARGIN,
    bufferPages: true,
    info: {
      Title: `Toll Statement - Unit ${displayUnit}`,
      Author: comp.name,
      Subject: "Commercial Toll Crossings & Deduction Schedule"
    }
  });

  doc.pipe(res);

  // Group tolls by Agency (e.g. 407 ETR, PA Turnpike, NY Thruway, etc.)
  const agencyMap = {};
  rows.forEach(r => {
    const agencyName = (r.agency || "Toll Authority").trim();
    if (!agencyMap[agencyName]) {
      agencyMap[agencyName] = { count: 0, usd: 0, cad: 0 };
    }
    agencyMap[agencyName].count++;
    agencyMap[agencyName].usd += Number(r.amount_usd || 0);
    agencyMap[agencyName].cad += Number(r.amount_cad || 0);
  });
  const sortedAgencies = Object.entries(agencyMap).sort((a, b) => b[1].cad - a[1].cad);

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
    .text("TOLL ACTIVITY & DEDUCTION STATEMENT", PAGE_MARGIN + 12, y + 8);
  
  const unitLabel = truck?.unit_number ? `UNIT: ${truck.unit_number}` : "FLEET RECONCILIATION";
  doc.text(unitLabel, PAGE_WIDTH - PAGE_MARGIN - 180, y + 8, { width: 170, align: "right" });

  y += 32;

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. UNIT & SUMMARY CARDS
  // ═══════════════════════════════════════════════════════════════════════════
  const colW = (CONTENT_WIDTH - 10) / 2;

  // Left card: Vehicle / Unit Details
  drawBox(doc, PAGE_MARGIN, y, colW, 60, { fillColor: colors.veryLightGray, strokeColor: colors.borderLight });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.navy).text("VEHICLE & TRANSPONDER DETAILS", PAGE_MARGIN + 10, y + 7);
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.black).text(truck ? `Unit ${truck.unit_number}` : "All Assigned & Unassigned Units", PAGE_MARGIN + 10, y + 20);
  doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray)
    .text(`Transponder / Tag #: ${truck?.tag_number || truck?.plate || "Multi-tag Activity"}`, PAGE_MARGIN + 10, y + 34, { width: colW - 20, ellipsis: true })
    .text(`VIN: ${truck?.vin || "Fleet Registered Vehicle"}`, PAGE_MARGIN + 10, y + 46);

  // Right card: Statement Period & Total Due
  const periodText = (startDate && endDate)
    ? `${formatDateDisplay(startDate)}  to  ${formatDateDisplay(endDate)}`
    : (startDate ? `From ${formatDateDisplay(startDate)}` : (endDate ? `Until ${formatDateDisplay(endDate)}` : (month ? month : "All Recorded Dates")));

  const rightX = PAGE_MARGIN + colW + 10;
  drawBox(doc, rightX, y, colW, 60, { fillColor: colors.veryLightGray, strokeColor: colors.borderLight });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.navy).text("STATEMENT FINANCIAL SUMMARY", rightX + 10, y + 7);
  doc.font("Helvetica").fontSize(8.5).fillColor(colors.darkGray)
    .text(`Period: `, rightX + 10, y + 20, { continued: true }).font("Helvetica-Bold").text(periodText);
  doc.font("Helvetica").text(`Tolls Net (USD): `, rightX + 10, y + 33, { continued: true }).font("Helvetica-Bold").text(fmtMoney(summary.total_usd));
  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.green)
    .text(`Total Deduction (CAD): ${fmtMoney(summary.total_cad)}`, rightX + 10, y + 46);

  y += 68;

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. EXECUTIVE KPI STRIP
  // ═══════════════════════════════════════════════════════════════════════════
  const kpiBoxW = (CONTENT_WIDTH - 9) / 4;
  const avgExRate = rows.length > 0 && rows[0].exchange_rate ? Number(rows[0].exchange_rate).toFixed(4) : "1.4000";
  const kpis = [
    { label: "Toll Crossings", val: `${rows.length}`, sub: "Transactions verified", border: colors.borderLight },
    { label: "Total Tolls (USD)", val: fmtMoney(summary.total_usd), sub: "Billed authority amount", border: colors.borderLight },
    { label: "Exchange Rate", val: `${avgExRate}`, sub: "1 USD -> CAD Rate", border: colors.borderLight },
    { label: "TOTAL CAD DEDUCTION", val: fmtMoney(summary.total_cad), sub: "Settlement total", color: colors.green, border: colors.green }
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
  // 4. TOLL AUTHORITY / AGENCY BREAKDOWN PILLS
  // ═══════════════════════════════════════════════════════════════════════════
  if (sortedAgencies.length > 0) {
    drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 22, { fillColor: colors.veryLightGray, strokeColor: colors.borderLight });
    doc.font("Helvetica-Bold").fontSize(7).fillColor(colors.navy).text("AGENCY BREAKDOWN:", PAGE_MARGIN + 8, y + 7);
    
    let aX = PAGE_MARGIN + 105;
    const maxX = PAGE_MARGIN + CONTENT_WIDTH - 8;

    for (let i = 0; i < sortedAgencies.length; i++) {
      const [agency, d] = sortedAgencies[i];
      const remainingCount = sortedAgencies.length - i;
      
      // If there are multiple remaining agencies, check if we need space for "Other"
      if (remainingCount > 1) {
        let otherCad = 0;
        let otherTxns = 0;
        for (let j = i; j < sortedAgencies.length; j++) {
          otherCad += sortedAgencies[j][1].cad;
          otherTxns += sortedAgencies[j][1].count;
        }
        const otherText = `Other (${remainingCount}): ${fmtMoney(otherCad)} (${otherTxns})`;
        const otherWidth = doc.widthOfString(otherText) + 12;

        const curText = `${agency}: ${fmtMoney(d.cad)} (${d.count})`;
        const curWidth = doc.widthOfString(curText) + 12;

        if (aX + curWidth + otherWidth > maxX && i >= 2) {
          doc.font("Helvetica").fontSize(7).fillColor(colors.darkGray).text(otherText, aX, y + 7);
          break;
        }
      }

      const aText = `${agency}: ${fmtMoney(d.cad)} (${d.count})`;
      const aWidth = doc.widthOfString(aText) + 12;
      if (aX + aWidth > maxX && i > 0) {
        let otherCad = 0;
        let otherTxns = 0;
        for (let j = i; j < sortedAgencies.length; j++) {
          otherCad += sortedAgencies[j][1].cad;
          otherTxns += sortedAgencies[j][1].count;
        }
        const otherText = `Other (${sortedAgencies.length - i}): ${fmtMoney(otherCad)} (${otherTxns})`;
        doc.font("Helvetica").fontSize(7).fillColor(colors.darkGray).text(otherText, aX, y + 7, { width: maxX - aX, ellipsis: true });
        break;
      }

      doc.font("Helvetica").fontSize(7).fillColor(colors.darkGray).text(aText, aX, y + 7);
      aX += aWidth;
    }
    y += 28;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. ITEMIZED TOLL CROSSINGS TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  const cols = [
    { id: "date", label: "Date", width: 56, align: "left" },
    { id: "time", label: "Time", width: 34, align: "center" },
    { id: "unit", label: "Unit", width: 36, align: "center" },
    { id: "tag", label: "Tag / Plate", width: 56, align: "left" },
    { id: "agency", label: "Agency", width: 92, align: "left" },
    { id: "route", label: "Plaza / Route", width: 138, align: "left" },
    { id: "usd", label: "USD ($)", width: 56, align: "right" },
    { id: "cad", label: "CAD ($)", width: 64, align: "right" }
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
      .text(`${comp.name}  •  TOLL STATEMENT  •  UNIT ${displayUnit.toUpperCase()}`, PAGE_MARGIN, PAGE_MARGIN);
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
    doc.text(formatDateDisplay(r.toll_date).replace(", 2026", ""), colDefs[0].x, y + 4, { width: colDefs[0].width - 2, align: colDefs[0].align });
    // Time
    doc.text(r.exit_time ? String(r.exit_time).slice(0, 5) : "-", colDefs[1].x, y + 4, { width: colDefs[1].width - 2, align: colDefs[1].align });
    // Unit
    doc.text(r.unit_number || "Unassigned", colDefs[2].x, y + 4, { width: colDefs[2].width - 2, align: colDefs[2].align });
    // Tag / Plate
    doc.text(r.tag_number || "-", colDefs[3].x, y + 4, { width: colDefs[3].width - 2, align: colDefs[3].align });
    // Agency
    doc.text((r.agency || "-").trim(), colDefs[4].x, y + 4, { width: colDefs[4].width - 4, align: colDefs[4].align, ellipsis: true });
    // Route
    const routeStr = r.entry_plaza ? `${r.entry_plaza} -> ${r.exit_plaza}` : (r.exit_plaza || "-");
    doc.text(routeStr.trim(), colDefs[5].x, y + 4, { width: colDefs[5].width - 4, align: colDefs[5].align, ellipsis: true });
    // USD
    doc.text(`$${Number(r.amount_usd || 0).toFixed(2)}`, colDefs[6].x, y + 4, { width: colDefs[6].width - 2, align: colDefs[6].align });
    // CAD
    doc.font("Helvetica-Bold").text(`$${Number(r.amount_cad || 0).toFixed(2)}`, colDefs[7].x, y + 4, { width: colDefs[7].width - 2, align: colDefs[7].align });

    y += rowHeight;
  });

  // Totals Row
  if (y + 24 > PAGE_HEIGHT - PAGE_MARGIN - 42) {
    doc.addPage();
    y = renderRunningHeader();
  }

  drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 20, { fillColor: colors.veryLightGray, strokeColor: colors.navy, lineWidth: 1 });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(colors.navy);
  doc.text(`TOTAL TOLL CHARGES (${rows.length} crossings)`, PAGE_MARGIN + 8, y + 6, {
    width: colDefs[6].x - (PAGE_MARGIN + 12),
    ellipsis: true
  });

  doc.fillColor(colors.black).text(fmtMoney(summary.total_usd), colDefs[6].x, y + 6, { width: colDefs[6].width - 2, align: "right" });
  doc.fillColor(colors.green).text(fmtMoney(summary.total_cad), colDefs[7].x, y + 6, { width: colDefs[7].width - 2, align: "right" });

  y += 28;

  // Authorization / Notes Footer Box
  if (y + 42 <= PAGE_HEIGHT - PAGE_MARGIN - 20) {
    drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 38, { fillColor: colors.white, strokeColor: colors.borderLight });
    doc.font("Helvetica").fontSize(7.2).fillColor(colors.mediumGray)
      .text("Notes: Toll crossing deductions are compiled directly from electronic transponder authority statements and converted to CAD.", PAGE_MARGIN + 10, y + 6)
      .text("Fleet Manager / Dispatch: _________________________________    Driver / Carrier: _________________________________", PAGE_MARGIN + 10, y + 21);
  }

  // Running Page Numbering
  const totalPages = doc.bufferedPageRange().count;
  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(i);
    const oldBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray)
      .text(`${comp.name}  •  Toll Statement  •  Page ${i + 1} of ${totalPages}`, PAGE_MARGIN, PAGE_HEIGHT - 22, {
        width: CONTENT_WIDTH,
        align: "center",
        lineBreak: false
      });
    doc.page.margins.bottom = oldBottom;
  }

  doc.end();
}

import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DEFAULT_COMPANY, getStaticLogoInfo } from "../../utils/pdfBranding.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PAGE_MARGIN = 36;
const PAGE_WIDTH = 612; // Letter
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
  blue: "#0284c7",
  blueLight: "#e0f2fe",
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

function fmtMoney(num) {
  return `$${Number(num || 0).toFixed(2)}`;
}

function fmtRate(num) {
  if (num === null || num === undefined) return "-";
  return `$${Number(num).toFixed(4)}`;
}

export function generateFuelComparisonPdf(res, { targetDate, dateFrom = null, dateTo = null, isRange = false, daysCount = 1, fillVolume = 500, summary = {}, rows = [], company = null, logoBuffer = null }, options = {}) {
  const comp = { ...COMPANY, ...(company || options.company || {}) };
  const logoSource = logoBuffer || options.logoBuffer || getStaticLogoInfo().buffer;
  const periodLabel = isRange ? `${dateFrom} to ${dateTo}` : targetDate;
  const doc = new PDFDocument({
    size: "letter",
    layout: "portrait",
    margin: PAGE_MARGIN,
    bufferPages: true,
    info: {
      Title: `Ontario Fuel Price Comparison - ${periodLabel}`,
      Author: comp.name,
      Subject: "Commercial Cardlock Rate Comparison - AVAAL vs Harnois"
    }
  });

  doc.pipe(res);

  let y = PAGE_MARGIN;

  // 1. Corporate Header
  doc.font("Helvetica-Bold").fontSize(15).fillColor(colors.navy).text(comp.name, PAGE_MARGIN, y);
  doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray)
    .text(comp.address, PAGE_MARGIN, y + 18)
    .text(comp.city, PAGE_MARGIN, y + 28)
    .text(`Email: ${comp.email}  |  Phone: ${comp.phone}  |  MC: ${comp.mcNo}`, PAGE_MARGIN, y + 38);

  if (logoSource) {
    try {
      doc.image(logoSource, PAGE_WIDTH - PAGE_MARGIN - 95, y - 10, { width: 95 });
    } catch (_) {}
  }

  y += 62;

  // Title Banner
  drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 24, { fillColor: colors.navy, strokeColor: colors.navy });
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(colors.white)
    .text(isRange ? "ONTARIO ESSO CARDLOCK MULTI-DAY PRICE COMPARISON" : "ONTARIO ESSO CARDLOCK DAILY PRICE COMPARISON", PAGE_MARGIN + 10, y + 7);
  const periodText = isRange
    ? `PERIOD: ${dateFrom} to ${dateTo} (${daysCount} DAYS)  |  ${fillVolume}L FILL`
    : `DATE: ${targetDate}  |  SIMULATION: ${fillVolume}L FILL`;
  doc.text(periodText, PAGE_WIDTH - PAGE_MARGIN - 260, y + 7, { width: 250, align: "right" });

  y += 30;

  // 2. Executive KPI Cards
  const kpiW = (CONTENT_WIDTH - 9) / 4;
  const kpis = [
    {
      label: isRange ? "Matched Station-Days" : "Compared Stations",
      val: isRange ? `${summary.matched_stations || 0}` : `${summary.matched_stations || 0} / ${summary.total_stations || 0}`,
      sub: isRange ? `${daysCount} days x ${summary.total_stations || 0} Ontario cardlocks` : "Active Ontario Cardlocks",
      border: colors.borderLight
    },
    {
      label: "AVAAL Cheaper",
      val: `${summary.avaal_cheaper_count || 0} ${isRange ? "Day-Sites" : "Sites"}`,
      sub: "Recommended on AVAAL Card",
      color: colors.green,
      border: colors.green
    },
    {
      label: "Harnois Cheaper",
      val: `${summary.harnois_cheaper_count || 0} ${isRange ? "Day-Sites" : "Sites"}`,
      sub: "Recommended on Harnois Card",
      color: colors.blue,
      border: colors.blue
    },
    {
      label: "Max Fill Savings",
      val: summary.max_savings_station ? fmtMoney(summary.max_savings_station.savings) : "$0.00",
      sub: summary.max_savings_station ? `${summary.max_savings_station.city} (${summary.max_savings_station.winner})` : "Per 500L Tank",
      color: colors.green,
      border: colors.green
    }
  ];

  kpis.forEach((k, idx) => {
    const kX = PAGE_MARGIN + idx * (kpiW + 3);
    drawBox(doc, kX, y, kpiW, 40, { fillColor: colors.white, strokeColor: k.border });
    doc.font("Helvetica-Bold").fontSize(6.8).fillColor(colors.mediumGray).text(k.label.toUpperCase(), kX + 8, y + 5);
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(k.color || colors.black).text(k.val, kX + 8, y + 16);
    doc.font("Helvetica").fontSize(6.8).fillColor(colors.darkGray).text(k.sub, kX + 8, y + 29, { width: kpiW - 12, ellipsis: true });
  });

  y += 46;

  // 3. Table Column Setup
  // Available width: 532 (4px padding inside 540 box)
  const cols = [
    { id: "name", label: "Station Location & Hub", width: isRange ? 122 : 172, align: "left" }
  ];
  if (isRange) {
    cols.push({ id: "date", label: "Date", width: 50, align: "left" });
  }
  cols.push(
    { id: "avaal", label: "AVAAL Gross", width: 72, align: "right" },
    { id: "harnois", label: "Harnois Gross", width: 72, align: "right" },
    { id: "diff", label: "Spread (¢/L)", width: 68, align: "right" },
    { id: "savings", label: `${fillVolume}L Savings`, width: 74, align: "right" },
    { id: "best", label: "Best Card", width: 74, align: "center" }
  );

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
      .text(`${comp.name}  •  ONTARIO FUEL PRICE COMPARISON  •  ${periodLabel}`, PAGE_MARGIN, PAGE_MARGIN);
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray)
      .text(`Simulation: ${fillVolume}L  |  Generated: ${new Date().toISOString().slice(0, 10)}`, PAGE_WIDTH - PAGE_MARGIN - 200, PAGE_MARGIN, { width: 200, align: "right" });
    doc.moveTo(PAGE_MARGIN, PAGE_MARGIN + 12).lineTo(PAGE_WIDTH - PAGE_MARGIN, PAGE_MARGIN + 12).lineWidth(0.5).strokeColor(colors.lightGray).stroke();
    doc.restore();
    return PAGE_MARGIN + 18;
  };

  y = renderTableHeader(y);

  // Rows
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

    // Station Name
    const hubTag = r.is_fleet_hub ? " [HUB]" : "";
    doc.font("Helvetica-Bold").text(`${r.canonical_name}${hubTag}`, colDefs[0].x, y + 4, { width: colDefs[0].width - 4, align: colDefs[0].align, ellipsis: true });
    doc.font("Helvetica");

    // Date column (range mode only)
    if (isRange) {
      doc.text(r.rate_date || "-", colDefs[1].x, y + 4, { width: colDefs[1].width - 2, align: colDefs[1].align });
    }
    const avaalIdx = isRange ? 2 : 1;
    const harnoisIdx = isRange ? 3 : 2;
    const diffIdx = isRange ? 4 : 3;
    const saveIdx = isRange ? 5 : 4;
    const bestIdx = isRange ? 6 : 5;

    // AVAAL
    doc.text(r.avaal_gross !== null ? fmtRate(r.avaal_gross) : "No Feed", colDefs[avaalIdx].x, y + 4, { width: colDefs[avaalIdx].width - 2, align: colDefs[avaalIdx].align });

    // Harnois
    doc.text(r.harnois_gross !== null ? fmtRate(r.harnois_gross) : "No Feed", colDefs[harnoisIdx].x, y + 4, { width: colDefs[harnoisIdx].width - 2, align: colDefs[harnoisIdx].align });

    // Diff (Spread in cents)
    if (r.diff_cents !== null) {
      const diffStr = r.diff_cents > 0 ? `+${r.diff_cents.toFixed(2)}¢` : `${r.diff_cents.toFixed(2)}¢`;
      doc.text(diffStr, colDefs[diffIdx].x, y + 4, { width: colDefs[diffIdx].width - 2, align: colDefs[diffIdx].align });
    } else {
      doc.text("-", colDefs[diffIdx].x, y + 4, { width: colDefs[diffIdx].width - 2, align: colDefs[diffIdx].align });
    }

    // Savings on Fill
    if (r.fill_savings > 0) {
      doc.font("Helvetica-Bold").fillColor(colors.green)
        .text(`Save ${fmtMoney(r.fill_savings)}`, colDefs[saveIdx].x, y + 4, { width: colDefs[saveIdx].width - 2, align: colDefs[saveIdx].align });
      doc.font("Helvetica").fillColor(colors.black);
    } else {
      doc.text("$0.00", colDefs[saveIdx].x, y + 4, { width: colDefs[saveIdx].width - 2, align: colDefs[saveIdx].align });
    }

    // Best Card Badge
    if (r.winner === "AVAAL") {
      doc.font("Helvetica-Bold").fillColor(colors.green).text("🟢 AVAAL", colDefs[bestIdx].x, y + 4, { width: colDefs[bestIdx].width - 2, align: colDefs[bestIdx].align });
    } else if (r.winner === "HARNOIS") {
      doc.font("Helvetica-Bold").fillColor(colors.blue).text("🔵 HARNOIS", colDefs[bestIdx].x, y + 4, { width: colDefs[bestIdx].width - 2, align: colDefs[bestIdx].align });
    } else if (r.winner === "EQUAL") {
      doc.font("Helvetica").fillColor(colors.mediumGray).text("⚪ EQUAL", colDefs[bestIdx].x, y + 4, { width: colDefs[bestIdx].width - 2, align: colDefs[bestIdx].align });
    } else {
      doc.font("Helvetica").fillColor(colors.mediumGray).text("-", colDefs[bestIdx].x, y + 4, { width: colDefs[bestIdx].width - 2, align: colDefs[bestIdx].align });
    }

    doc.fillColor(colors.black);
    y += rowHeight;
  });

  // Footer notes
  if (y + 36 <= PAGE_HEIGHT - PAGE_MARGIN - 20) {
    y += 10;
    drawBox(doc, PAGE_MARGIN, y, CONTENT_WIDTH, 26, { fillColor: colors.white, strokeColor: colors.borderLight });
    doc.font("Helvetica").fontSize(7).fillColor(colors.mediumGray)
      .text("Notes: All prices are Gross CAD $/L including Ontario Provincial Fuel Tax (9.0¢) and 13% HST. Simulating standard 500-litre commercial fill.", PAGE_MARGIN + 8, y + 5)
      .text("Green/Blue winner badges indicate optimal fleet card to use for each fueling location on this date.", PAGE_MARGIN + 8, y + 15);
  }

  // Running Page Numbering
  const totalPages = doc.bufferedPageRange().count;
  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(i);
    const oldBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(7.5).fillColor(colors.mediumGray)
      .text(`${comp.name}  •  Ontario Fuel Price Comparison  •  Page ${i + 1} of ${totalPages}`, PAGE_MARGIN, PAGE_HEIGHT - 22, {
        width: CONTENT_WIDTH,
        align: "center",
        lineBreak: false
      });
    doc.page.margins.bottom = oldBottom;
  }

  doc.end();
}

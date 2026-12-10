import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { DEFAULT_COMPANY, getStaticLogoInfo } from "../../utils/pdfBranding.js";

const PAGE_MARGIN = 36;
const PAGE_SIZE = "letter"; // 612 x 792
const PAGE_HEIGHT = 792;
const PAGE_WIDTH = 612;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2; // 540

const COMPANY = DEFAULT_COMPANY;

function fmt(n) {
  return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d) {
  if (!d) return "-";
  const dateObj = new Date(d);
  return dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function generateCustomerSoaPdf(res, customer, invoices, payments = [], options = {}) {
  const generatedAt = new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const comp = { ...COMPANY, ...(options.company || {}) };
  const logoSource = options.logoBuffer || getStaticLogoInfo().buffer;

  let totalUsd = 0;
  let totalCad = 0;
  let originalCadTotal = 0;
  let paidCadTotal = 0;
  let originalUsdTotal = 0;
  let paidUsdTotal = 0;

  const agingBuckets = {
    current: { usd: 0, cad: 0 },
    "1-30": { usd: 0, cad: 0 },
    "31-60": { usd: 0, cad: 0 },
    "61-90": { usd: 0, cad: 0 },
    "90+": { usd: 0, cad: 0 }
  };

  const activeInvoices = (invoices || []).filter((inv) => {
    const status = String(inv.status || "").toLowerCase().trim();
    if (["paid", "closed", "cancelled", "void"].includes(status)) return false;
    const origUsd = Number(inv.amount_usd || 0);
    const origCad = Number(inv.amount_cad || 0);
    const paidUsd = Number(inv.paid_amount_usd || 0);
    const paidCad = Number(inv.paid_amount_cad || 0);
    const balanceUsd = Math.max(0, origUsd - paidUsd);
    const balanceCad = Math.max(0, origCad - paidCad);
    return balanceUsd > 0.005 || balanceCad > 0.005;
  });

  const processedInvoices = activeInvoices.map((inv) => {
    let daysPastDue = 0;
    if (inv.due_date) {
      const dueDate = new Date(inv.due_date);
      dueDate.setHours(0, 0, 0, 0);
      daysPastDue = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
    }

    const origUsd = Number(inv.amount_usd || 0);
    const origCad = Number(inv.amount_cad || 0);
    const paidUsd = Number(inv.paid_amount_usd || 0);
    const paidCad = Number(inv.paid_amount_cad || 0);
    const balanceUsd = Math.max(0, origUsd - paidUsd);
    const balanceCad = Math.max(0, origCad - paidCad);

    totalUsd += balanceUsd;
    totalCad += balanceCad;
    originalCadTotal += origCad;
    paidCadTotal += paidCad;
    originalUsdTotal += origUsd;
    paidUsdTotal += paidUsd;

    let bucket = "current";
    if (daysPastDue > 90) bucket = "90+";
    else if (daysPastDue > 60) bucket = "61-90";
    else if (daysPastDue > 30) bucket = "31-60";
    else if (daysPastDue > 0) bucket = "1-30";

    agingBuckets[bucket].usd += balanceUsd;
    agingBuckets[bucket].cad += balanceCad;

    const isCad = origCad > 0 || origUsd === 0;
    const currency = isCad ? "CAD" : "USD";
    const origAmt = isCad ? origCad : origUsd;
    const paidAmt = isCad ? paidCad : paidUsd;
    const balAmt = isCad ? balanceCad : balanceUsd;

    return {
      ...inv,
      daysPastDue,
      origUsd,
      origCad,
      paidUsd,
      paidCad,
      balanceUsd,
      balanceCad,
      isCad,
      currency,
      origAmt,
      paidAmt,
      balAmt
    };
  });

  const doc = new PDFDocument({
    margin: PAGE_MARGIN,
    size: PAGE_SIZE,
    layout: "portrait",
    bufferPages: true,
    info: {
      Title: `Statement of Account - ${customer.name}`,
      Author: COMPANY.name,
      Subject: "Commercial Accounts Receivable Statement"
    }
  });

  doc.pipe(res);

  const accountNo = `CUST-${String(customer.id).padStart(4, "0")}`;
  const statementDateStr = generatedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  function drawFirstPageHeader() {
    doc.save();
    let textX = PAGE_MARGIN;
    if (logoSource) {
      try {
        doc.image(logoSource, PAGE_MARGIN, PAGE_MARGIN - 2, { height: 42 });
        textX = PAGE_MARGIN + 65;
      } catch (e) {}
    }

    // Company Information
    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(13.5).text(comp.name, textX, PAGE_MARGIN);
    doc.fillColor("#334155").font("Helvetica").fontSize(7.5).text(`${comp.address}, ${comp.city}`, textX, PAGE_MARGIN + 16);
    doc.fillColor("#64748b").font("Helvetica").fontSize(7).text(`Phone: ${comp.phone}   |   Email: ${comp.email}`, textX, PAGE_MARGIN + 26);
    doc.text(`MC: ${comp.mcNo}   |   Business No (BN): ${comp.businessNo}`, textX, PAGE_MARGIN + 36);

    // Right-aligned Document Title Block
    const rightBlockW = 230;
    const rightX = PAGE_WIDTH - PAGE_MARGIN - rightBlockW;

    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(13).text("STATEMENT OF ACCOUNT", rightX, PAGE_MARGIN + 15, { width: rightBlockW, align: "right" });

    doc.moveTo(PAGE_MARGIN, PAGE_MARGIN + 52).lineTo(PAGE_WIDTH - PAGE_MARGIN, PAGE_MARGIN + 52).lineWidth(1.2).strokeColor("#0f172a").stroke();
    doc.restore();
    return PAGE_MARGIN + 62;
  }

  function drawRunningHeader() {
    doc.save();
    const origTopMargin = doc.page.margins.top;
    doc.page.margins.top = 0;
    doc.fillColor("#1e3a8a").font("Helvetica-Bold").fontSize(8)
      .text(`${COMPANY.name}  •  STATEMENT OF ACCOUNT  •  ${customer.name.toUpperCase()}`, PAGE_MARGIN, PAGE_MARGIN - 8, { width: 340, ellipsis: true, lineBreak: false });
    doc.fillColor("#64748b").font("Helvetica").fontSize(7.5)
      .text(`Ref: ${accountNo}  |  ${statementDateStr}`, PAGE_WIDTH - PAGE_MARGIN - 180, PAGE_MARGIN - 8, { width: 180, align: "right", lineBreak: false });

    doc.moveTo(PAGE_MARGIN, PAGE_MARGIN + 6).lineTo(PAGE_WIDTH - PAGE_MARGIN, PAGE_MARGIN + 6).lineWidth(0.5).strokeColor("#cbd5e1").stroke();
    doc.page.margins.top = origTopMargin;
    doc.restore();
    return PAGE_MARGIN + 14;
  }

  let y = drawFirstPageHeader();

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. METADATA & TOTAL SUMMARY CARDS
  // ═══════════════════════════════════════════════════════════════════════════
  const cardGap = 10;
  const cardHeight = 58;
  const card1Width = 165;
  const card2Width = 165;
  const card3Width = CONTENT_WIDTH - card1Width - card2Width - (cardGap * 2); // 190

  // Card 1: Billed To
  const c1X = PAGE_MARGIN;
  doc.save();
  doc.roundedRect(c1X, y, card1Width, cardHeight, 5).fillAndStroke("#f8fafc", "#e2e8f0");
  doc.fillColor("#64748b").font("Helvetica-Bold").fontSize(6.8).text("BILLED TO", c1X + 10, y + 7);
  doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8.8).text(customer.name, c1X + 10, y + 18, { width: card1Width - 20, ellipsis: true });
  const contactText = customer.contact_info || customer.address || "Contact details on file";
  doc.fillColor("#475569").font("Helvetica").fontSize(7.2).text(contactText, c1X + 10, y + 30, { width: card1Width - 20, height: 25, ellipsis: true });
  doc.restore();

  // Card 2: Account Terms & Details
  const c2X = c1X + card1Width + cardGap;
  doc.save();
  doc.roundedRect(c2X, y, card2Width, cardHeight, 5).fillAndStroke("#f8fafc", "#e2e8f0");
  doc.fillColor("#64748b").font("Helvetica-Bold").fontSize(6.8).text("ACCOUNT TERMS & DETAILS", c2X + 10, y + 7);
  doc.fillColor("#475569").font("Helvetica").fontSize(7.3);
  doc.text(`Account No: `, c2X + 10, y + 18, { continued: true }).font("Helvetica-Bold").fillColor("#0f172a").text(accountNo);
  doc.font("Helvetica").fillColor("#475569").text(`Payment Terms: `, c2X + 10, y + 28, { continued: true }).font("Helvetica-Bold").fillColor("#0f172a").text(`Net ${customer.payment_terms ?? 7} Days`);
  doc.font("Helvetica").fillColor("#475569").text(`Credit Limit: `, c2X + 10, y + 38, { continued: true }).font("Helvetica-Bold").fillColor("#0f172a").text(customer.credit_limit ? `$${fmt(customer.credit_limit)}` : "Standard Terms");
  doc.font("Helvetica").fillColor("#475569").text(`Statement Date: `, c2X + 10, y + 47, { continued: true }).font("Helvetica-Bold").fillColor("#0f172a").text(statementDateStr);
  doc.restore();

  // Card 3: Total Outstanding Balance (Dark Navy)
  const c3X = c2X + card2Width + cardGap;
  doc.save();
  doc.roundedRect(c3X, y, card3Width, cardHeight, 5).fill("#0f172a");
  doc.fillColor("#94a3b8").font("Helvetica-Bold").fontSize(6.8).text("TOTAL OUTSTANDING BALANCE", c3X + 10, y + 7, { width: card3Width - 20, align: "right" });

  if (totalCad > 0 && totalUsd > 0) {
    doc.fillColor("#38bdf8").font("Helvetica-Bold").fontSize(13).text(`CAD $${fmt(totalCad)}`, c3X + 10, y + 18, { width: card3Width - 20, align: "right" });
    doc.fillColor("#a5f3fc").font("Helvetica-Bold").fontSize(10.5).text(`USD $${fmt(totalUsd)}`, c3X + 10, y + 33, { width: card3Width - 20, align: "right" });
    doc.fillColor("#94a3b8").font("Helvetica").fontSize(6.5).text("DUAL CURRENCY ACCOUNT", c3X + 10, y + 46, { width: card3Width - 20, align: "right" });
  } else if (totalCad > 0) {
    doc.fillColor("#38bdf8").font("Helvetica-Bold").fontSize(14).text(`CAD $${fmt(totalCad)}`, c3X + 10, y + 20, { width: card3Width - 20, align: "right" });
    doc.fillColor("#94a3b8").font("Helvetica").fontSize(7).text("USD Balance: $0.00", c3X + 10, y + 41, { width: card3Width - 20, align: "right" });
  } else if (totalUsd > 0) {
    doc.fillColor("#38bdf8").font("Helvetica-Bold").fontSize(14).text(`USD $${fmt(totalUsd)}`, c3X + 10, y + 20, { width: card3Width - 20, align: "right" });
    doc.fillColor("#94a3b8").font("Helvetica").fontSize(7).text("CAD Balance: $0.00", c3X + 10, y + 41, { width: card3Width - 20, align: "right" });
  } else {
    doc.fillColor("#4ade80").font("Helvetica-Bold").fontSize(14).text("$0.00", c3X + 10, y + 20, { width: card3Width - 20, align: "right" });
    doc.fillColor("#94a3b8").font("Helvetica").fontSize(7).text("Account In Good Standing", c3X + 10, y + 41, { width: card3Width - 20, align: "right" });
  }
  doc.restore();

  y += cardHeight + 10;

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. AGING SUMMARY TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  const agingCols = [
    { label: "Aging Currency", width: 90, align: "left" },
    { label: "Current", width: 75, align: "right" },
    { label: "1–30 Days", width: 75, align: "right" },
    { label: "31–60 Days", width: 75, align: "right" },
    { label: "61–90 Days", width: 75, align: "right" },
    { label: "90+ Days", width: 75, align: "right" },
    { label: "Total Due", width: 75, align: "right" }
  ];

  const agingRowHeight = 17;
  const agingHeaderHeight = 17;
  const agingRowsCount = (totalCad > 0 ? 1 : 0) + (totalUsd > 0 ? 1 : 0) || 1;
  const totalAgingHeight = agingHeaderHeight + agingRowsCount * agingRowHeight;

  doc.save();
  doc.roundedRect(PAGE_MARGIN, y, CONTENT_WIDTH, totalAgingHeight, 5).fillAndStroke("#f8fafc", "#e2e8f0");
  doc.roundedRect(PAGE_MARGIN, y, CONTENT_WIDTH, agingHeaderHeight, 5).fill("#f1f5f9");
  doc.rect(PAGE_MARGIN, y + agingHeaderHeight - 4, CONTENT_WIDTH, 4).fill("#f1f5f9");
  doc.moveTo(PAGE_MARGIN, y + agingHeaderHeight).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y + agingHeaderHeight).lineWidth(0.5).strokeColor("#cbd5e1").stroke();

  // Aging Headers
  doc.fillColor("#475569").font("Helvetica-Bold").fontSize(6.8);
  let curX = PAGE_MARGIN + 8;
  agingCols.forEach((col) => {
    doc.text(col.label.toUpperCase(), curX, y + 5, { width: col.width - 16, align: col.align });
    curX += col.width;
  });

  let rowY = y + agingHeaderHeight;
  const renderAgingRow = (curr, curTotal, buckets) => {
    doc.save();
    let rx = PAGE_MARGIN + 8;
    doc.fillColor("#1e3a8a").font("Helvetica-Bold").fontSize(7.5);
    doc.text(curr, rx, rowY + 4, { width: agingCols[0].width - 16, align: "left" });
    rx += agingCols[0].width;

    doc.font("Helvetica").fillColor("#1e293b").fontSize(7.5);
    doc.text(`$${fmt(buckets.current[curr.toLowerCase()])}`, rx, rowY + 4, { width: agingCols[1].width - 16, align: "right" });
    rx += agingCols[1].width;

    // Overdue buckets in red if > 0
    const b1_30 = buckets["1-30"][curr.toLowerCase()];
    doc.fillColor(b1_30 > 0 ? "#b91c1c" : "#1e293b").font(b1_30 > 0 ? "Helvetica-Bold" : "Helvetica")
      .text(`$${fmt(b1_30)}`, rx, rowY + 4, { width: agingCols[2].width - 16, align: "right" });
    rx += agingCols[2].width;

    const b31_60 = buckets["31-60"][curr.toLowerCase()];
    doc.fillColor(b31_60 > 0 ? "#b91c1c" : "#1e293b").font(b31_60 > 0 ? "Helvetica-Bold" : "Helvetica")
      .text(`$${fmt(b31_60)}`, rx, rowY + 4, { width: agingCols[3].width - 16, align: "right" });
    rx += agingCols[3].width;

    const b61_90 = buckets["61-90"][curr.toLowerCase()];
    doc.fillColor(b61_90 > 0 ? "#b91c1c" : "#1e293b").font(b61_90 > 0 ? "Helvetica-Bold" : "Helvetica")
      .text(`$${fmt(b61_90)}`, rx, rowY + 4, { width: agingCols[4].width - 16, align: "right" });
    rx += agingCols[4].width;

    const b90 = buckets["90+"][curr.toLowerCase()];
    doc.fillColor(b90 > 0 ? "#b91c1c" : "#1e293b").font(b90 > 0 ? "Helvetica-Bold" : "Helvetica")
      .text(`$${fmt(b90)}`, rx, rowY + 4, { width: agingCols[5].width - 16, align: "right" });
    rx += agingCols[5].width;

    doc.fillColor("#0f172a").font("Helvetica-Bold").text(`$${fmt(curTotal)}`, rx, rowY + 4, { width: agingCols[6].width - 16, align: "right" });
    doc.restore();
    rowY += agingRowHeight;
  };

  if (totalCad > 0 || totalUsd === 0) {
    renderAgingRow("CAD", totalCad, agingBuckets);
  }
  if (totalUsd > 0) {
    renderAgingRow("USD", totalUsd, agingBuckets);
  }
  doc.restore();

  y += totalAgingHeight + 10;

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. OUTSTANDING INVOICES TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  doc.fillColor("#1e3a8a").font("Helvetica-Bold").fontSize(8.5).text("OUTSTANDING INVOICES", PAGE_MARGIN, y);
  y += 11;
  doc.moveTo(PAGE_MARGIN, y).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y).lineWidth(1.5).strokeColor("#1e3a8a").stroke();
  y += 6;

  // Total width: 64 + 58 + 66 + 66 + 68 + 64 + 66 + 88 = 540
  const invCols = [
    { label: "Invoice #", width: 64, align: "left" },
    { label: "Load #", width: 58, align: "left" },
    { label: "Issued", width: 66, align: "center" },
    { label: "Due Date", width: 66, align: "center" },
    { label: "Aging / Status", width: 68, align: "center" },
    { label: "Original", width: 64, align: "right" },
    { label: "Paid to Date", width: 66, align: "right" },
    { label: "Balance Due", width: 88, align: "right" }
  ];

  function drawInvoiceTableHeader(yPos) {
    doc.save();
    doc.rect(PAGE_MARGIN, yPos, CONTENT_WIDTH, 16).fill("#f1f5f9");
    doc.moveTo(PAGE_MARGIN, yPos).lineTo(PAGE_MARGIN + CONTENT_WIDTH, yPos).lineWidth(0.5).strokeColor("#cbd5e1").stroke();
    doc.moveTo(PAGE_MARGIN, yPos + 16).lineTo(PAGE_MARGIN + CONTENT_WIDTH, yPos + 16).lineWidth(0.5).strokeColor("#cbd5e1").stroke();

    doc.fillColor("#334155").font("Helvetica-Bold").fontSize(6.8);
    let ix = PAGE_MARGIN + 5;
    invCols.forEach((col) => {
      doc.text(col.label.toUpperCase(), ix, yPos + 4.5, { width: col.width - 10, align: col.align, lineBreak: false });
      ix += col.width;
    });
    doc.restore();
    return yPos + 16;
  }

  y = drawInvoiceTableHeader(y);

  if (processedInvoices.length === 0) {
    doc.fillColor("#64748b").font("Helvetica-Bold").fontSize(8).text("No outstanding invoices on file. Account is up to date.", PAGE_MARGIN + 6, y + 10, { align: "center", width: CONTENT_WIDTH });
    y += 24;
  } else {
    // Define Aging Tiers matching top aging table
    const TIERS = [
      {
        id: "90+",
        label: "90+ DAYS OVERDUE",
        filter: (d) => d > 90,
        bgColor: "#fff1f2",
        borderColor: "#fecdd3",
        accentColor: "#dc2626",
        textColor: "#991b1b"
      },
      {
        id: "61-90",
        label: "61–90 DAYS OVERDUE",
        filter: (d) => d >= 61 && d <= 90,
        bgColor: "#fff1f2",
        borderColor: "#fecdd3",
        accentColor: "#e11d48",
        textColor: "#9f1239"
      },
      {
        id: "31-60",
        label: "31–60 DAYS OVERDUE",
        filter: (d) => d >= 31 && d <= 60,
        bgColor: "#fffbeb",
        borderColor: "#fde68a",
        accentColor: "#f59e0b",
        textColor: "#92400e"
      },
      {
        id: "1-30",
        label: "1–30 DAYS OVERDUE",
        filter: (d) => d >= 1 && d <= 30,
        bgColor: "#f8fafc",
        borderColor: "#e2e8f0",
        accentColor: "#64748b",
        textColor: "#334155"
      },
      {
        id: "current",
        label: "CURRENT (NOT YET DUE)",
        filter: (d) => d <= 0,
        bgColor: "#f0fdf4",
        borderColor: "#bbf7d0",
        accentColor: "#10b981",
        textColor: "#166534"
      }
    ];

    let globalRowIdx = 0;

    TIERS.forEach((tier) => {
      const tierInvoices = processedInvoices
        .filter((inv) => tier.filter(inv.daysPastDue))
        .sort((a, b) => new Date(a.due_date || a.created_at) - new Date(b.due_date || b.created_at));

      if (tierInvoices.length === 0) return;

      const tierBalance = tierInvoices.reduce((sum, inv) => sum + inv.balAmt, 0);

      // Check space for tier header + at least 1 row
      if (y + 14 + 16 > PAGE_HEIGHT - PAGE_MARGIN - 42) {
        doc.addPage();
        y = drawRunningHeader();
        y = drawInvoiceTableHeader(y);
      }

      // Group Header Row
      const groupH = 14;
      doc.save();
      doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, groupH).fill(tier.bgColor);
      doc.rect(PAGE_MARGIN, y, 3, groupH).fill(tier.accentColor);
      doc.moveTo(PAGE_MARGIN, y).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y).lineWidth(0.4).strokeColor(tier.borderColor).stroke();
      doc.moveTo(PAGE_MARGIN, y + groupH).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y + groupH).lineWidth(0.4).strokeColor(tier.borderColor).stroke();

      const balColX = PAGE_MARGIN + invCols.slice(0, 7).reduce((sum, c) => sum + c.width, 0); // 488
      const balColW = invCols[7].width; // 88

      // Tier Title on Left
      doc.fillColor(tier.textColor).font("Helvetica-Bold").fontSize(6.5)
        .text(`${tier.label}  (${tierInvoices.length} ${tierInvoices.length === 1 ? "INVOICE" : "INVOICES"})`, PAGE_MARGIN + 8, y + 3.5, { width: balColX - PAGE_MARGIN - 60, lineBreak: false });

      // Subtotal label right before the balance column
      doc.fillColor("#64748b").font("Helvetica").fontSize(6.5)
        .text("Subtotal:", balColX - 60, y + 3.5, { width: 55, align: "right", lineBreak: false });

      // Subtotal amount aligned EXACTLY over Balance Due figures
      doc.fillColor(tier.textColor).font("Helvetica-Bold").fontSize(7.5)
        .text(`$${fmt(tierBalance)}`, balColX + 5, y + 3, { width: balColW - 10, align: "right", lineBreak: false });
      doc.restore();
      y += groupH;

      tierInvoices.forEach((inv) => {
        if (y + 16 > PAGE_HEIGHT - PAGE_MARGIN - 42) {
          doc.addPage();
          y = drawRunningHeader();
          y = drawInvoiceTableHeader(y);
        }

        const rowH = 15.5;
        doc.save();
        if (globalRowIdx % 2 === 1) {
          doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, rowH).fill("#f8fafc");
        }
        globalRowIdx++;

        let ix = PAGE_MARGIN + 5;

        // Invoice #
        const displayInv = inv.internal_load_number ? `RE${inv.internal_load_number}` : `#${inv.id}`;
        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(7.4);
        doc.text(displayInv, ix, y + 4, { width: invCols[0].width - 10, align: "left", lineBreak: false });
        ix += invCols[0].width;

        // Load #
        doc.fillColor("#475569").font("Helvetica").fontSize(7.4);
        doc.text(inv.load_id || "-", ix, y + 4, { width: invCols[1].width - 10, align: "left", lineBreak: false });
        ix += invCols[1].width;

        // Issued (with full year)
        doc.text(fmtDate(inv.submitted_at || inv.created_at), ix, y + 4, { width: invCols[2].width - 10, align: "center", lineBreak: false });
        ix += invCols[2].width;

        // Due Date (with full year)
        doc.text(fmtDate(inv.due_date), ix, y + 4, { width: invCols[3].width - 10, align: "center", lineBreak: false });
        ix += invCols[3].width;

        // Consolidated Concise Status / Aging Pill Badge
        const isOverdue = inv.daysPastDue > 0;
        const isDueToday = inv.daysPastDue === 0;
        const badgeW = isOverdue ? 36 : (isDueToday ? 38 : 46);
        const badgeH = 11;
        const badgeX = ix + (invCols[4].width - 10 - badgeW) / 2;
        const badgeY = y + 2.2;

        let badgeText = "";
        let badgeBg = "#f8fafc";
        let badgeBorder = "#cbd5e1";
        let badgeTextColor = "#334155";

        if (isOverdue) {
          badgeText = `+${inv.daysPastDue}d`;
          badgeBg = "#fef2f2";
          badgeBorder = "#fecaca";
          badgeTextColor = "#dc2626";
        } else if (isDueToday) {
          badgeText = "Today";
          badgeBg = "#fffbeb";
          badgeBorder = "#fde68a";
          badgeTextColor = "#d97706";
        } else {
          badgeText = `${Math.abs(inv.daysPastDue)}d left`;
          badgeBg = "#f0fdf4";
          badgeBorder = "#bbf7d0";
          badgeTextColor = "#16a34a";
        }

        doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 2.5).fillAndStroke(badgeBg, badgeBorder);
        doc.fillColor(badgeTextColor).font("Helvetica-Bold").fontSize(6.2).text(badgeText, badgeX, badgeY + 2.4, { width: badgeW, align: "center", lineBreak: false });
        ix += invCols[4].width;

        // Original Amount (softened secondary gray)
        doc.fillColor("#64748b").font("Helvetica").fontSize(7.2).text(`$${fmt(inv.origAmt)}`, ix, y + 4, { width: invCols[5].width - 10, align: "right", lineBreak: false });
        ix += invCols[5].width;

        // Paid to Date (muted zero with en-dash)
        if (inv.paidAmt > 0) {
          doc.fillColor("#64748b").font("Helvetica").fontSize(7.2).text(`$${fmt(inv.paidAmt)}`, ix, y + 4, { width: invCols[6].width - 10, align: "right", lineBreak: false });
        } else {
          doc.fillColor("#94a3b8").font("Helvetica").fontSize(7.5).text("—", ix, y + 4, { width: invCols[6].width - 10, align: "right", lineBreak: false });
        }
        ix += invCols[6].width;

        // Balance Due (emphasized bold slate)
        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(7.8).text(`$${fmt(inv.balAmt)}`, ix, y + 3.8, { width: invCols[7].width - 10, align: "right", lineBreak: false });

        doc.moveTo(PAGE_MARGIN, y + rowH).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y + rowH).lineWidth(0.3).strokeColor("#f1f5f9").stroke();
        doc.restore();

        y += rowH;
      });
    });

    // Totals Rows
    const drawTotalRow = (label, curr, orig, paid, bal) => {
      if (y + 19 > PAGE_HEIGHT - PAGE_MARGIN - 42) {
        doc.addPage();
        y = drawRunningHeader();
      }

      doc.save();
      doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, 18).fill("#f1f5f9");
      doc.moveTo(PAGE_MARGIN, y).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y).lineWidth(1.2).strokeColor("#94a3b8").stroke();
      doc.moveTo(PAGE_MARGIN, y + 18).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y + 18).lineWidth(1.2).strokeColor("#94a3b8").stroke();

      const span5W = invCols.slice(0, 5).reduce((sum, c) => sum + c.width, 0); // 322
      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(7.5).text(label, PAGE_MARGIN + 6, y + 5, { width: span5W - 12, align: "left", lineBreak: false });

      let tx = PAGE_MARGIN + span5W + 5;

      doc.fillColor("#64748b").font("Helvetica").fontSize(7.2).text(`$${fmt(orig)}`, tx, y + 5, { width: invCols[5].width - 10, align: "right", lineBreak: false });
      tx += invCols[5].width;

      doc.fillColor("#64748b").font("Helvetica").fontSize(7.2).text(paid > 0 ? `$${fmt(paid)}` : "—", tx, y + 5, { width: invCols[6].width - 10, align: "right", lineBreak: false });
      tx += invCols[6].width;

      doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(8).text(`$${fmt(bal)}`, tx, y + 4.6, { width: invCols[7].width - 10, align: "right", lineBreak: false });
      doc.restore();
      y += 19;
    };

    if (totalCad > 0 && totalUsd > 0) {
      drawTotalRow("TOTAL OUTSTANDING BALANCE (CAD)", "CAD", originalCadTotal, paidCadTotal, totalCad);
      drawTotalRow("TOTAL OUTSTANDING BALANCE (USD)", "USD", originalUsdTotal, paidUsdTotal, totalUsd);
    } else if (totalCad > 0 || totalUsd === 0) {
      drawTotalRow("TOTAL OUTSTANDING BALANCE (CAD)", "CAD", originalCadTotal || totalCad, paidCadTotal, totalCad);
    } else {
      drawTotalRow("TOTAL OUTSTANDING BALANCE (USD)", "USD", originalUsdTotal || totalUsd, paidUsdTotal, totalUsd);
    }

    y += 8;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. SETTLEMENT & PAYMENT AUDIT TRAIL (PAGE BREAK)
  // ═══════════════════════════════════════════════════════════════════════════
  if (payments && payments.length > 0) {
    doc.addPage();
    y = drawRunningHeader();

    doc.fillColor("#1e3a8a").font("Helvetica-Bold").fontSize(8.5).text("SETTLEMENT & PAYMENT AUDIT TRAIL", PAGE_MARGIN, y);
    y += 11;
    doc.moveTo(PAGE_MARGIN, y).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y).lineWidth(1.5).strokeColor("#1e3a8a").stroke();
    y += 6;

    // Total width: 55+65+65+35+75+70+80+95 = 540
    const payCols = [
      { label: "Date", width: 55, align: "center" },
      { label: "Invoice #", width: 65, align: "left" },
      { label: "Load #", width: 65, align: "left" },
      { label: "Curr", width: 35, align: "center" },
      { label: "Billed Amount", width: 75, align: "right" },
      { label: "Deductions", width: 70, align: "right" },
      { label: "Amount Paid", width: 80, align: "right" },
      { label: "Payment Method & Ref", width: 95, align: "left" }
    ];

    function drawPaymentTableHeader(yPos) {
      doc.save();
      doc.rect(PAGE_MARGIN, yPos, CONTENT_WIDTH, 17).fill("#f1f5f9");
      doc.moveTo(PAGE_MARGIN, yPos).lineTo(PAGE_MARGIN + CONTENT_WIDTH, yPos).lineWidth(0.5).strokeColor("#cbd5e1").stroke();
      doc.moveTo(PAGE_MARGIN, yPos + 17).lineTo(PAGE_MARGIN + CONTENT_WIDTH, yPos + 17).lineWidth(0.5).strokeColor("#cbd5e1").stroke();

      doc.fillColor("#334155").font("Helvetica-Bold").fontSize(6.8);
      let px = PAGE_MARGIN + 5;
      payCols.forEach((col) => {
        doc.text(col.label.toUpperCase(), px, yPos + 5, { width: col.width - 10, align: col.align });
        px += col.width;
      });
      doc.restore();
      return yPos + 17;
    }

    y = drawPaymentTableHeader(y);

    payments.forEach((pmt, index) => {
      if (y + 18 > PAGE_HEIGHT - PAGE_MARGIN - 42) {
        doc.addPage();
        y = drawRunningHeader();
        y = drawPaymentTableHeader(y);
      }

      doc.save();
      if (index % 2 === 1) {
        doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, 17).fill("#f8fafc");
      }

      let px = PAGE_MARGIN + 5;
      doc.fillColor("#1e293b").font("Helvetica").fontSize(7.5);

      // Date
      doc.text(fmtDate(pmt.payment_date).replace(/, \d{4}/, ""), px, y + 4.5, { width: payCols[0].width - 10, align: "center" });
      px += payCols[0].width;

      // Invoice #
      const pmtInv = pmt.internal_load_number ? `RE${pmt.internal_load_number}` : (pmt.invoice_id ? `#${pmt.invoice_id}` : "-");
      doc.font("Helvetica-Bold").text(pmtInv, px, y + 4.5, { width: payCols[1].width - 10, align: "left" });
      doc.font("Helvetica");
      px += payCols[1].width;

      // Load #
      doc.text(pmt.load_id || "-", px, y + 4.5, { width: payCols[2].width - 10, align: "left" });
      px += payCols[2].width;

      // Currency
      const pmtIsCad = Number(pmt.amount_cad || 0) > 0 || Number(pmt.amount_usd || 0) === 0;
      const pmtCurr = pmtIsCad ? "CAD" : "USD";
      doc.font("Helvetica-Bold").text(pmtCurr, px, y + 4.5, { width: payCols[3].width - 10, align: "center" });
      doc.font("Helvetica");
      px += payCols[3].width;

      // Billed Amount, Deductions, Amount Paid
      const pmtPaid = pmtIsCad ? Number(pmt.amount_cad || 0) : Number(pmt.amount_usd || 0);
      const pmtFee = pmtIsCad ? Number(pmt.quickpay_fee_cad || 0) : Number(pmt.quickpay_fee_usd || 0);
      let pmtOrig = pmtIsCad ? Number(pmt.invoice_amount_cad || 0) : Number(pmt.invoice_amount_usd || 0);
      if (pmtOrig === 0) pmtOrig = pmtPaid + pmtFee;

      doc.text(`$${fmt(pmtOrig)}`, px, y + 4.5, { width: payCols[4].width - 10, align: "right" });
      px += payCols[4].width;

      if (pmtFee > 0) doc.fillColor("#b91c1c");
      doc.text(`$${fmt(pmtFee)}`, px, y + 4.5, { width: payCols[5].width - 10, align: "right" });
      doc.fillColor("#1e293b");
      px += payCols[5].width;

      doc.font("Helvetica-Bold").fillColor("#166534").text(`$${fmt(pmtPaid)}`, px, y + 4.5, { width: payCols[6].width - 10, align: "right" });
      doc.font("Helvetica").fillColor("#1e293b");
      px += payCols[6].width;

      // Method / Reference
      const methodLabel = (pmt.method || "Bank Transfer").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      const methodDisplay = pmt.reference ? `${methodLabel} (${pmt.reference})` : methodLabel;
      doc.text(methodDisplay, px, y + 4.5, { width: payCols[7].width - 10, align: "left", ellipsis: true });

      doc.moveTo(PAGE_MARGIN, y + 17).lineTo(PAGE_MARGIN + CONTENT_WIDTH, y + 17).lineWidth(0.3).strokeColor("#f1f5f9").stroke();
      doc.restore();

      y += 17;
    });

    y += 10;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. REMITTANCE INSTRUCTIONS & SIGN-OFF
  // ═══════════════════════════════════════════════════════════════════════════
  // Remittance box is 44 + 10 = 54 height; Sign-off is 36 height => total ~90
  if (y + 90 > PAGE_HEIGHT - PAGE_MARGIN - 20) {
    doc.addPage();
    y = drawRunningHeader();
  }

  doc.save();
  doc.roundedRect(PAGE_MARGIN, y, CONTENT_WIDTH, 44, 4).fillAndStroke("#f8fafc", "#cbd5e1");
  doc.rect(PAGE_MARGIN, y, 4, 44).fill("#1e3a8a"); // Navy left accent
  doc.fillColor("#1e3a8a").font("Helvetica-Bold").fontSize(7.5).text("Remittance Instructions & Banking Details:", PAGE_MARGIN + 12, y + 6);
  doc.font("Helvetica").fontSize(7.2).fillColor("#334155")
    .text("Please remit payments via Interac e-Transfer or EFT directly to ", PAGE_MARGIN + 12, y + 17, { continued: true })
    .font("Helvetica-Bold").text(COMPANY.remitEmail, { continued: false });
  doc.font("Helvetica").fontSize(7.2).fillColor("#334155")
    .text("Include Account Reference ", PAGE_MARGIN + 12, y + 27, { continued: true })
    .font("Helvetica-Bold").text(accountNo, { continued: true })
    .font("Helvetica").text(" and specific invoice numbers with all payment remittances.", { continued: false });
  doc.font("Helvetica").fontSize(6.8).fillColor("#64748b")
    .text(`Billing inquiries & ACH/Wire routing: Phone: ${COMPANY.phone}   |   Email: ${COMPANY.email}`, PAGE_MARGIN + 12, y + 36);
  doc.restore();

  y += 54;

  // AR Sign-off Block
  doc.save();
  doc.moveTo(PAGE_MARGIN, y + 20).lineTo(PAGE_MARGIN + 170, y + 20).lineWidth(0.7).strokeColor("#cbd5e1").stroke();
  doc.font("Helvetica-Bold").fontSize(7.2).fillColor("#1e293b").text("Accounts Receivable Department", PAGE_MARGIN, y + 23);
  doc.font("Helvetica").fontSize(6.8).fillColor("#64748b").text(COMPANY.name, PAGE_MARGIN, y + 32);

  doc.font("Helvetica").fontSize(6.8).fillColor("#94a3b8")
    .text(`Generated from ${COMPANY.name} on ${statementDateStr}`, PAGE_WIDTH - PAGE_MARGIN - 240, y + 23, { width: 240, align: "right" })
    .text("Official computer-generated statement of account.", PAGE_WIDTH - PAGE_MARGIN - 240, y + 32, { width: 240, align: "right" });
  doc.restore();

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. RUNNING FOOTER WITH DYNAMIC PAGE NUMBERS
  // ═══════════════════════════════════════════════════════════════════════════
  const totalPages = doc.bufferedPageRange().count;
  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(i);
    doc.save();
    const origBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // Prevent PDFKit auto-page-break when drawing in footer zone

    doc.moveTo(PAGE_MARGIN, PAGE_HEIGHT - 24).lineTo(PAGE_WIDTH - PAGE_MARGIN, PAGE_HEIGHT - 24).lineWidth(0.4).strokeColor("#e2e8f0").stroke();
    doc.font("Helvetica").fontSize(7).fillColor("#718096")
      .text(`${COMPANY.name}   •   Statement of Account   •   ${customer.name}`, PAGE_MARGIN, PAGE_HEIGHT - 18, { width: 340, ellipsis: true, lineBreak: false });
    doc.text(`Page ${i + 1} of ${totalPages}`, PAGE_WIDTH - PAGE_MARGIN - 120, PAGE_HEIGHT - 18, { width: 120, align: "right", lineBreak: false });

    doc.page.margins.bottom = origBottomMargin;
    doc.restore();
  }

  doc.end();
}


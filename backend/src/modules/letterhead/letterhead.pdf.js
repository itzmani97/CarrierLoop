import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DEFAULT_COMPANY } from "../../utils/pdfBranding.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Assets
const logoPng = path.resolve(__dirname, "../../assets/logo.png");
const logoPath = fs.existsSync(logoPng) ? logoPng : null;

const sigStrokePng = path.resolve(__dirname, "../../assets/signature_stroke.png");
const fallbackSigPng = path.resolve(__dirname, "../../assets/signature.png");
const sigPath = fs.existsSync(sigStrokePng) ? sigStrokePng : (fs.existsSync(fallbackSigPng) ? fallbackSigPng : null);

const cornerPng = path.resolve(__dirname, "../../assets/letterhead_corner.png");
const cornerPath = fs.existsSync(cornerPng) ? cornerPng : null;

const PAGE_MARGIN = 44;
const PAGE_SIZE = "letter"; // 612 x 792 pt
const PAGE_HEIGHT = 792;
const PAGE_WIDTH = 612;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2; // 524 pt
const BRAND_RED = "#c8102e";

export function generateLetterheadPdf(res, options = {}) {
  const {
    date = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
    reference = "",
    body = "",
    isBlank = false,
    includeSignature = true,
    signerName = process.env.DEFAULT_SIGNER_NAME || "Authorized Signer",
    signerTitle = "Director",
    textAlign = "left",
    company = {}
  } = options;

  const COMPANY = {
    name: company.name || DEFAULT_COMPANY.name,
    address: [company.address || DEFAULT_COMPANY.address, company.city || DEFAULT_COMPANY.city].filter(Boolean).join(", "),
    phone1: company.phone || DEFAULT_COMPANY.phone,
    phone2: company.phone2 || DEFAULT_COMPANY.phone2 || "",
    email: company.email || DEFAULT_COMPANY.email,
    website: company.website || DEFAULT_COMPANY.website,
    street: company.address || DEFAULT_COMPANY.address,
    cityPostal: company.city || DEFAULT_COMPANY.city
  };
  const logoSource = company.logoBuffer || logoPath;

  const doc = new PDFDocument({
    margin: PAGE_MARGIN,
    size: PAGE_SIZE,
    layout: "portrait",
    bufferPages: true,
    info: {
      Title: reference ? `${COMPANY.name} - Letter (${reference})` : `${COMPANY.name} - Official Letterhead`,
      Author: COMPANY.name,
      Subject: "Official Company Letter"
    }
  });

  doc.pipe(res);

  // Draw Top Branded Header (Centered Logo + Address + Red Rule)
  function drawFirstPageHeader() {
    doc.save();

    // 1. Centered Company Logo
    let logoBottomY = 82;
    if (logoSource) {
      try {
        const logoImg = doc.openImage(logoSource);
        const logoH = 50;
        const logoW = (logoImg.width / logoImg.height) * logoH;
        const logoX = (PAGE_WIDTH - logoW) / 2;
        doc.image(logoImg, logoX, 32, { height: logoH });
        logoBottomY = 32 + logoH;
      } catch (e) {
        console.error("Failed to render logo on letterhead:", e);
      }
    }

    // 2. Centered Red Company Address
    const addressY = logoBottomY + 12;
    doc.fillColor(BRAND_RED)
      .font("Helvetica-Bold")
      .fontSize(11.5)
      .text(COMPANY.address, 0, addressY, { width: PAGE_WIDTH, align: "center" });

    // 3. Red Dividing Horizontal Line
    const lineY = addressY + 22;
    doc.moveTo(PAGE_MARGIN, lineY)
      .lineTo(PAGE_WIDTH - PAGE_MARGIN, lineY)
      .lineWidth(1.5)
      .strokeColor(BRAND_RED)
      .stroke();

    doc.restore();
    return lineY + 22;
  }

  // Draw Running Header for Page 2+
  function drawRunningHeader() {
    doc.save();
    const origTop = doc.page.margins.top;
    doc.page.margins.top = 0;

    doc.fillColor(BRAND_RED).font("Helvetica-Bold").fontSize(8.5)
      .text(COMPANY.name, PAGE_MARGIN, PAGE_MARGIN - 8, { width: 300, lineBreak: false });

    if (reference) {
      doc.fillColor("#64748b").font("Helvetica").fontSize(8)
        .text(`Ref: ${reference}`, PAGE_WIDTH - PAGE_MARGIN - 220, PAGE_MARGIN - 8, { width: 220, align: "right", lineBreak: false });
    }

    doc.moveTo(PAGE_MARGIN, PAGE_MARGIN + 6).lineTo(PAGE_WIDTH - PAGE_MARGIN, PAGE_MARGIN + 6).lineWidth(0.6).strokeColor(BRAND_RED).stroke();
    doc.page.margins.top = origTop;
    doc.restore();

    return PAGE_MARGIN + 22;
  }

  // Draw Bottom Branded Footer (Left Connected Badges + Right Red Corner Graphic)
  function drawFirstPageFooter() {
    doc.save();

    // Right Corner Graphic (Flush to bottom-right corner)
    if (cornerPath) {
      try {
        const cornerW = 210;
        const cornerH = 146;
        doc.image(cornerPath, PAGE_WIDTH - cornerW, PAGE_HEIGHT - cornerH, { width: cornerW, height: cornerH });
      } catch (e) {
        console.error("Failed to render corner graphic on letterhead:", e);
      }
    }

    // Left Connected Contact Badges
    const iconCenterX = PAGE_MARGIN + 10;
    const cyPhone = 680;
    const cyWeb = 716;
    const cyPin = 752;

    // Red vertical connecting line
    doc.moveTo(iconCenterX, cyPhone).lineTo(iconCenterX, cyPin).lineWidth(1.8).strokeColor(BRAND_RED).stroke();

    const drawBadge = (cy, type, text1, text2) => {
      // Red filled circle
      doc.circle(iconCenterX, cy, 8.5).fillColor(BRAND_RED).fill();

      // White vector icon
      doc.save();
      doc.translate(iconCenterX, cy);
      if (type === "phone") {
        doc.path("M -3.2 -2.5 C -3.5 -1.5 -2.5 1.5 0 3 C 2.5 4.5 4 4.5 4.5 3.8 L 3.5 2.5 L 2.2 2.8 C 1.5 2 0 -0.2 0 -1 L 0.5 -2 L -1 -3 Z")
          .fillColor("#ffffff").fill();
      } else if (type === "web") {
        doc.circle(0, 0, 4.5).lineWidth(1).strokeColor("#ffffff").stroke();
        doc.moveTo(-4.5, 0).lineTo(4.5, 0).lineWidth(0.8).strokeColor("#ffffff").stroke();
        doc.ellipse(0, 0, 2.2, 4.5).lineWidth(0.8).strokeColor("#ffffff").stroke();
      } else if (type === "pin") {
        doc.path("M 0 -4 C -2.2 -4 -3.8 -2.2 -3.8 0 C -3.8 2.2 0 4.5 0 4.5 C 0 4.5 3.8 2.2 3.8 0 C 3.8 -2.2 2.2 -4 0 -4 Z M 0 -0.5 C 0.7 -0.5 1.3 0 1.3 0.7 C 1.3 1.4 0.7 2 0 2 C -0.7 2 -1.3 1.4 -1.3 0.7 C -1.3 0 -0.7 -0.5 0 -0.5 Z")
          .fillColor("#ffffff").fill();
      }
      doc.restore();

      // Text beside icon
      const textX = iconCenterX + 16;
      doc.fillColor("#1f2937").font("Helvetica").fontSize(8.2).lineGap(2)
        .text(text1, textX, cy - 7, { lineBreak: false });
      if (text2) {
        doc.text(text2, textX, cy + 3.5, { lineBreak: false });
      }
    };

    drawBadge(cyPhone, "phone", COMPANY.phone1, COMPANY.phone2);
    drawBadge(cyWeb, "web", COMPANY.email, COMPANY.website);
    drawBadge(cyPin, "pin", COMPANY.street, COMPANY.cityPostal);

    doc.restore();
  }

  // Draw Running Footer for multi-page documents
  function drawRunningFooter(pageIndex, totalPages) {
    doc.save();
    const origBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    doc.moveTo(PAGE_MARGIN, PAGE_HEIGHT - 28).lineTo(PAGE_WIDTH - PAGE_MARGIN, PAGE_HEIGHT - 28).lineWidth(0.4).strokeColor("#cbd5e1").stroke();
    doc.fillColor("#64748b").font("Helvetica").fontSize(7.5)
      .text(`${COMPANY.name}   •   ${COMPANY.address}   •   ${COMPANY.phone1}`, PAGE_MARGIN, PAGE_HEIGHT - 20, { width: 380, ellipsis: true, lineBreak: false });

    if (totalPages > 1) {
      doc.text(`Page ${pageIndex + 1} of ${totalPages}`, PAGE_WIDTH - PAGE_MARGIN - 120, PAGE_HEIGHT - 20, { width: 120, align: "right", lineBreak: false });
    }

    doc.page.margins.bottom = origBottom;
    doc.restore();
  }

  let y = drawFirstPageHeader();

  if (!isBlank) {
    // 1. Date
    if (date && date.trim()) {
      doc.fillColor("#111827").font("Helvetica").fontSize(11.5).text(date.trim(), PAGE_MARGIN, y);
      y += 22;
    }

    // 2. Reference / Subject
    if (reference && reference.trim()) {
      let refText = reference.trim();
      if (refText.toLowerCase().startsWith("re:")) {
        refText = refText.slice(3).trim();
      } else if (refText.toLowerCase().startsWith("ref:")) {
        refText = refText.slice(4).trim();
      }

      doc.fillColor("#111827").font("Helvetica").fontSize(11).text("Re: ", PAGE_MARGIN, y, { continued: true });
      doc.font("Helvetica-Bold").text(refText, { continued: false });
      y += 24;
    } else {
      y += 6;
    }

    // 3. Body paragraphs & Bullet points
    const rawLines = (body || "").split(/\r?\n/);
    const maxContentY = PAGE_HEIGHT - 170; // Leave ample room for footer and signature

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        y += 10; // Blank line spacing
        continue;
      }

      // Check if line is a bullet item
      const isBullet = trimmed.startsWith("•") || trimmed.startsWith("-") || trimmed.startsWith("*");
      const bulletText = isBullet ? trimmed.replace(/^[\s•\-\*]+/, "").trim() : trimmed;

      // Estimate height before drawing
      const font = "Helvetica";
      const fontSize = 10.5;
      const drawWidth = isBullet ? CONTENT_WIDTH - 22 : CONTENT_WIDTH;
      doc.font(font).fontSize(fontSize);
      const neededHeight = doc.heightOfString(bulletText, { width: drawWidth, lineGap: 3.5 });

      if (y + neededHeight > maxContentY) {
        doc.addPage();
        y = drawRunningHeader();
      }

      if (isBullet) {
        doc.fillColor("#1f2937").font("Helvetica").fontSize(fontSize).text("•", PAGE_MARGIN + 8, y);
        doc.text(bulletText, PAGE_MARGIN + 22, y, { width: drawWidth, lineGap: 3.5, align: textAlign });
        y = doc.y + 5;
      } else {
        doc.fillColor("#1f2937").font("Helvetica").fontSize(fontSize).text(bulletText, PAGE_MARGIN, y, { width: drawWidth, lineGap: 3.5, align: textAlign });
        y = doc.y + 4;
      }
    }

    // 4. Signer Block
    const signerBlockHeight = 60;
    if (y + signerBlockHeight > maxContentY) {
      doc.addPage();
      y = drawRunningHeader();
    }

    y += 18;
    doc.fillColor("#111827").font("Helvetica-Bold").fontSize(13.5).text(signerName, PAGE_MARGIN, y);
    y = doc.y + 4;

    doc.fillColor("#111827").font("Helvetica").fontSize(11.5).text(signerTitle, PAGE_MARGIN, y);
    const titleWidth = doc.widthOfString(signerTitle);

    if (includeSignature && sigPath) {
      try {
        doc.image(sigPath, PAGE_MARGIN + titleWidth + 12, y - 9, { height: 28 });
      } catch (e) {
        console.error("Failed to render signature stroke on letterhead:", e);
      }
    }
  } else if (includeSignature && sigPath) {
    // Blank Letterhead: draw signature block cleanly above footer
    const sigY = PAGE_HEIGHT - 210;
    doc.fillColor("#111827").font("Helvetica-Bold").fontSize(13.5).text(signerName, PAGE_MARGIN, sigY);
    doc.fillColor("#111827").font("Helvetica").fontSize(11.5).text(signerTitle, PAGE_MARGIN, sigY + 18);
    const titleWidth = doc.widthOfString(signerTitle);
    try {
      doc.image(sigPath, PAGE_MARGIN + titleWidth + 12, sigY + 10, { height: 28 });
    } catch (e) {
      console.error("Failed to render signature on blank letterhead:", e);
    }
  }

  // Draw Footers on all buffered pages
  const totalPages = doc.bufferedPageRange().count;
  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(i);
    if (i === 0) {
      drawFirstPageFooter();
    } else {
      drawRunningFooter(i, totalPages);
    }
  }

  doc.end();
}

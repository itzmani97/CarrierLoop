import PDFDocument from "pdfkit";
import { query } from "../../db/pool.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DEFAULT_COMPANY, resolveOrganizationBranding } from "../../utils/pdfBranding.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PAGE_MARGIN = 40;
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

const COMPANY = { ...DEFAULT_COMPANY };

/**
 * Generate a service invoice PDF (repairs, maintenance, towing, etc.)
 * @param {Object} res - Express response object
 * @param {Object} invoice - Invoice data with line items
 */
export function generateServiceInvoicePdf(res, invoice) {
  const doc = new PDFDocument({
    size: "letter",
    layout: "portrait",
    margin: PAGE_MARGIN,
    info: {
      Title: `Service Invoice RE${invoice.internal_load_number}`,
      Author: COMPANY.name
    }
  });

  doc.pipe(res);

  const colors = {
    darkBlue: "#1a1a6c",
    red: "#cc0000",
    black: "#000000",
    darkGray: "#333333",
    mediumGray: "#666666",
    lightGray: "#cccccc",
    veryLightGray: "#f0f0f0",
    white: "#ffffff"
  };

  const drawLine = (x1, y1, x2, y2, color = colors.black, width = 1) => {
    doc.save().moveTo(x1, y1).lineTo(x2, y2).lineWidth(width).strokeColor(color).stroke().restore();
  };

  const drawDottedLine = (x1, y1, x2, y2, color = colors.black) => {
    doc.save().moveTo(x1, y1).lineTo(x2, y2).lineWidth(0.5).dash(3, { space: 3 }).strokeColor(color).stroke().restore();
  };

  const drawBox = (x, y, w, h, opts = {}) => {
    doc.save().rect(x, y, w, h).fillAndStroke(opts.fillColor || colors.white, opts.strokeColor || colors.lightGray, opts.strokeWidth || 0.5).restore();
  };

  const formatCurrency = (amount, currency = "CAD") => {
    const num = Number(amount) || 0;
    return `${currency} ${num.toFixed(2)}`;
  };

  const formatDate = (date) => {
    if (!date) return "";
    const d = new Date(date);
    return d.toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" });
  };

  const loadNumber = invoice.internal_load_number || "";
  const invoiceNumber = `RE${loadNumber}`;
  const invoiceDate = formatDate(invoice.submitted_at || invoice.created_at || new Date());
  const items = invoice.items || [];
  const currency = invoice.currency || "CAD";

  const customerName = invoice.customer_name || "";
  const serviceType = invoice.service_type || "Service";
  const vehicleUnit = invoice.vehicle_unit || "";
  const serviceDescription = invoice.service_description || "";
  const taxRate = Number(invoice.tax_rate) || 0;
  const discountAmount = Number(invoice.discount_amount) || 0;

  let y = PAGE_MARGIN;

  // ═══════════════════════════════════════════════════════════════════════════
  // HEADER
  // ═══════════════════════════════════════════════════════════════════════════
  doc.font("Helvetica-Bold").fontSize(18).fillColor(colors.darkBlue)
    .text(COMPANY.name, PAGE_MARGIN, y);
  doc.font("Helvetica").fontSize(9).fillColor(colors.darkGray)
    .text(COMPANY.address, PAGE_MARGIN, y + 22)
    .text(COMPANY.city, PAGE_MARGIN, y + 33)
    .text(COMPANY.email, PAGE_MARGIN, y + 44)
    .text(`PH : ${COMPANY.phone}`, PAGE_MARGIN, y + 55)
    .text(`Fax: `, PAGE_MARGIN, y + 66);

  // Logo — prefer org's uploaded base64 logo, fallback to static file
  const logoPngPath = path.resolve(__dirname, "../../assets/logo.png");
  const logoJpgPath = path.resolve(__dirname, "../../assets/logo.jpg");
  let hasLogo = false;
  let logoSource = null;
  const orgLogoBase64 = invoice._orgLogoBase64 || null;

  if (orgLogoBase64 && orgLogoBase64.startsWith("data:image/")) {
    const base64Data = orgLogoBase64.split(",")[1];
    if (base64Data) { logoSource = Buffer.from(base64Data, "base64"); hasLogo = true; }
  } else if (fs.existsSync(logoPngPath)) { hasLogo = true; logoSource = logoPngPath; }
  else if (fs.existsSync(logoJpgPath)) { hasLogo = true; logoSource = logoJpgPath; }

  let headerHeight = 85;
  if (hasLogo) {
    doc.image(logoSource, PAGE_WIDTH - PAGE_MARGIN - 150, y, { width: 150 });
    doc.font("Helvetica-Bold").fontSize(28).fillColor(colors.darkBlue)
      .text("Service Invoice", PAGE_MARGIN, y + 155, { width: CONTENT_WIDTH, align: "right" });
    headerHeight = 185;
  } else {
    doc.font("Helvetica-Bold").fontSize(28).fillColor(colors.darkBlue)
      .text("Service Invoice", PAGE_MARGIN, y + 10, { width: CONTENT_WIDTH });
  }
  y += headerHeight;
  drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 2);
  y += 15;

  // ═══════════════════════════════════════════════════════════════════════════
  // BILL TO & INVOICE DETAILS
  // ═══════════════════════════════════════════════════════════════════════════
  const billToWidth = 280;
  const detailsWidth = 220;

  drawBox(PAGE_MARGIN, y, billToWidth, 100);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.darkGray)
    .text("Bill To:", PAGE_MARGIN + 10, y + 8);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(colors.black)
    .text(customerName, PAGE_MARGIN + 10, y + 22, { width: billToWidth - 20 });
  doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray);
  let billToY = y + 40;
  if (invoice.customer_address) {
    doc.text(invoice.customer_address, PAGE_MARGIN + 10, billToY, { width: billToWidth - 20 });
    billToY += 12;
  }
  doc.text("Tel:", PAGE_MARGIN + 10, billToY);
  doc.text("Fax:", PAGE_MARGIN + 10, billToY + 12);
  doc.text("Email:", PAGE_MARGIN + 10, billToY + 24);

  const detailsX = PAGE_MARGIN + billToWidth + 10;
  drawBox(detailsX, y, detailsWidth, 100);

  const ds = y + 15;
  const dlh = 18;
  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.darkGray);
  doc.text("Invoice # :", detailsX + 10, ds);
  doc.font("Helvetica").text(invoiceNumber, detailsX + 80, ds);
  doc.font("Helvetica-Bold").text("Date :", detailsX + 10, ds + dlh);
  doc.font("Helvetica").text(invoiceDate, detailsX + 80, ds + dlh);
  doc.font("Helvetica-Bold").text("Service Type :", detailsX + 10, ds + dlh * 2);
  doc.font("Helvetica").text(serviceType, detailsX + 80, ds + dlh * 2);
  doc.font("Helvetica-Bold").text("Vehicle Unit :", detailsX + 10, ds + dlh * 3);
  doc.font("Helvetica").text(vehicleUnit, detailsX + 80, ds + dlh * 3);

  y += 115;

  // ═══════════════════════════════════════════════════════════════════════════
  // SERVICE DESCRIPTION
  // ═══════════════════════════════════════════════════════════════════════════
  if (serviceDescription) {
    drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 1);
    y += 8;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.black)
      .text("Service Description:", PAGE_MARGIN, y);
    y += 14;
    doc.font("Helvetica").fontSize(9).fillColor(colors.darkGray)
      .text(serviceDescription, PAGE_MARGIN, y, { width: CONTENT_WIDTH });
    y += doc.heightOfString(serviceDescription, { width: CONTENT_WIDTH }) + 10;
    drawDottedLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y);
    y += 10;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LINE ITEMS TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  const colDesc = PAGE_MARGIN;
  const colQty = PAGE_MARGIN + 300;
  const colUnit = PAGE_MARGIN + 360;
  const colAmount = PAGE_WIDTH - PAGE_MARGIN - 70;
  const colWidth = 60;

  // Table header
  drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, 22, { fillColor: colors.darkBlue });
  doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.white)
    .text("Description", colDesc + 8, y + 7)
    .text("Qty", colQty, y + 7, { width: colWidth, align: "center" })
    .text("Unit Price", colUnit, y + 7, { width: colWidth, align: "center" })
    .text("Amount", colAmount, y + 7, { width: 70, align: "right" });
  y += 28;

  // Separate items by category
  const parts = items.filter(i => i.category === "parts");
  const labour = items.filter(i => i.category === "labour");
  const other = items.filter(i => i.category === "other");

  const renderSection = (title, sectionItems) => {
    if (sectionItems.length === 0) return;
    // Section header
    doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.darkBlue)
      .text(title, PAGE_MARGIN + 5, y);
    y += 14;
    drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.lightGray, 0.5);
    y += 6;

    sectionItems.forEach((item) => {
      doc.font("Helvetica").fontSize(8).fillColor(colors.black)
        .text(item.description || "", colDesc + 10, y, { width: 280 })
        .text(String(item.quantity || 1), colQty, y, { width: colWidth, align: "center" })
        .text(formatCurrency(item.unit_price, currency), colUnit, y, { width: colWidth, align: "center" })
        .text(formatCurrency(item.amount || (item.quantity * item.unit_price), currency), colAmount, y, { width: 70, align: "right" });
      y += 16;
    });
    y += 4;
  };

  renderSection("PARTS", parts);
  renderSection("LABOUR", labour);
  renderSection("OTHER CHARGES", other);

  // If no items
  if (items.length === 0) {
    doc.font("Helvetica").fontSize(8).fillColor(colors.mediumGray)
      .text("No line items", PAGE_MARGIN + 10, y);
    y += 20;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TOTALS
  // ═══════════════════════════════════════════════════════════════════════════
  y += 5;
  drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 1);
  y += 10;

  // Calculate totals
  const subtotal = items.reduce((sum, i) => sum + (Number(i.amount) || Number(i.quantity) * Number(i.unit_price) || 0), 0);
  const taxAmount = subtotal * (taxRate / 100);
  const total = subtotal + taxAmount - discountAmount;

  const totalsX = PAGE_WIDTH - PAGE_MARGIN - 210;
  const totalsLabelWidth = 130;
  const totalsValueWidth = 80;

  doc.font("Helvetica").fontSize(9).fillColor(colors.darkGray);
  doc.text("Subtotal:", totalsX, y, { width: totalsLabelWidth, align: "right" });
  doc.font("Helvetica-Bold").fillColor(colors.black)
    .text(formatCurrency(subtotal, currency), totalsX + totalsLabelWidth, y, { width: totalsValueWidth, align: "right" });
  y += 18;

  if (discountAmount > 0) {
    doc.font("Helvetica").fontSize(9).fillColor(colors.darkGray);
    doc.text("Discount:", totalsX, y, { width: totalsLabelWidth, align: "right" });
    doc.font("Helvetica-Bold").fillColor(colors.red)
      .text(`-${formatCurrency(discountAmount, currency)}`, totalsX + totalsLabelWidth, y, { width: totalsValueWidth, align: "right" });
    y += 18;
  }

  if (taxRate > 0) {
    doc.font("Helvetica").fontSize(9).fillColor(colors.darkGray);
    doc.text(`Tax (${taxRate}%):`, totalsX, y, { width: totalsLabelWidth, align: "right" });
    doc.font("Helvetica-Bold").fillColor(colors.black)
      .text(formatCurrency(taxAmount, currency), totalsX + totalsLabelWidth, y, { width: totalsValueWidth, align: "right" });
    y += 18;
  }

  drawLine(totalsX, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 2);
  y += 8;

  doc.font("Helvetica-Bold").fontSize(11).fillColor(colors.darkBlue);
  doc.text("TOTAL", totalsX, y, { width: totalsLabelWidth, align: "right" });
  doc.text(formatCurrency(total, currency), totalsX + totalsLabelWidth, y, { width: totalsValueWidth, align: "right" });
  y += 20;
  drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 2);
  y += 15;

  // ═══════════════════════════════════════════════════════════════════════════
  // NOTES
  // ═══════════════════════════════════════════════════════════════════════════
  let notesBoxHeight = 55;
  const customNotes = invoice.notes ? invoice.notes.trim() : "";
  
  if (customNotes) {
    notesBoxHeight += 18 + doc.heightOfString(customNotes, { width: CONTENT_WIDTH - 20 });
  }

  drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, notesBoxHeight);
  doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.black)
    .text("Notes:", PAGE_MARGIN + 10, y + 8);
  doc.font("Helvetica").fontSize(8)
    .text(`Business No # ${COMPANY.businessNo}`, PAGE_MARGIN + 10, y + 22)
    .text(`MC No # ${COMPANY.mcNo}`, PAGE_MARGIN + 10, y + 34);

  if (customNotes) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.black)
      .text("Additional Notes:", PAGE_MARGIN + 10, y + 48);
    doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray)
      .text(customNotes, PAGE_MARGIN + 10, y + 58, { width: CONTENT_WIDTH - 20 });
  }

  doc.end();
}

/**
 * Fetch invoice + line items from DB and generate service invoice PDF
 */
export async function generateServiceInvoicePdfFromDb(invoiceId, res) {
  const invoiceResult = await query(
    `SELECT i.*, c.name AS customer_name, c.contact_info AS customer_address,
            o.name AS o_name, o.address AS o_address, o.city AS o_city,
            o.state AS o_state, o.zip AS o_zip, o.country AS o_country,
            o.phone AS o_phone, o.email AS o_email, o.logo_url AS o_logo_url
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.customer_id
     LEFT JOIN organizations o ON o.id = i.organization_id
     WHERE i.id = $1`,
    [invoiceId]
  );

  if (!invoiceResult.rows[0]) throw new Error("Invoice not found");

  const invoice = invoiceResult.rows[0];

  // Override COMPANY with org-specific info
  const branding = await resolveOrganizationBranding(invoice.organization_id);
  COMPANY.name = (invoice.o_name || branding.name || COMPANY.name).toUpperCase();
  COMPANY.address = invoice.o_address || branding.address || COMPANY.address;
  COMPANY.city = [invoice.o_city, invoice.o_state, invoice.o_zip, invoice.o_country].filter(Boolean).join(", ") || branding.city || COMPANY.city;
  COMPANY.phone = invoice.o_phone || branding.phone || COMPANY.phone;
  COMPANY.email = invoice.o_email || branding.email || COMPANY.email;

  // Pass base64 logo into invoice object for use in generateServiceInvoicePdf
  invoice._orgLogoBase64 = invoice.o_logo_url || branding.rawLogoUrl || null;

  const itemsResult = await query(
    `SELECT * FROM service_invoice_items WHERE invoice_id = $1 ORDER BY sort_order, id`,
    [invoiceId]
  );

  invoice.items = itemsResult.rows;

  generateServiceInvoicePdf(res, invoice);
}

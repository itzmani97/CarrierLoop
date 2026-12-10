import PDFDocument from "pdfkit";
import { query } from "../../db/pool.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DEFAULT_COMPANY, resolveOrganizationBranding } from "../../utils/pdfBranding.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PAGE_MARGIN = 40;
const PAGE_WIDTH = 612; // Letter size
const PAGE_HEIGHT = 792;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

// Company Info (cloned so per-request organization branding never mutates shared defaults)
const COMPANY = { ...DEFAULT_COMPANY };

/**
 * Generate a broker invoice PDF and pipe it to the response
 * @param {Object} res - Express response object
 * @param {Object} invoice - Invoice data with load details
 * @param {Object} options - Additional options like company overrides
 */
export function generateBrokerInvoicePdf(res, invoice, options = {}) {
  const doc = new PDFDocument({
    size: "letter",
    layout: "portrait",
    margin: PAGE_MARGIN,
    info: {
      Title: `Invoice RE${invoice.internal_load_number}`,
      Author: COMPANY.name
    }
  });

  doc.pipe(res);

  // Colors
  const colors = {
    darkBlue: "#1a1a6c",
    red: "#cc0000",
    black: "#000000",
    darkGray: "#333333",
    mediumGray: "#666666",
    lightGray: "#cccccc",
    white: "#ffffff"
  };

  // Helper functions
  const drawLine = (x1, y1, x2, y2, color = colors.black, width = 1) => {
    doc.save()
      .moveTo(x1, y1)
      .lineTo(x2, y2)
      .lineWidth(width)
      .strokeColor(color)
      .stroke()
      .restore();
  };

  const drawDottedLine = (x1, y1, x2, y2, color = colors.black) => {
    doc.save()
      .moveTo(x1, y1)
      .lineTo(x2, y2)
      .lineWidth(0.5)
      .dash(2, { space: 2 })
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

  const drawDottedBox = (x, y, width, height) => {
    doc.save()
      .rect(x, y, width, height)
      .lineWidth(0.5)
      .dash(2, { space: 2 })
      .strokeColor(colors.black)
      .stroke()
      .restore();
  };

  const formatCurrency = (amount, currency = "USD") => {
    const num = Number(amount) || 0;
    return `${num.toFixed(2)} (${currency})`;
  };

  const formatDate = (date) => {
    if (!date) return "";
    const d = new Date(date);
    return d.toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" });
  };

  // Get invoice data
  const loadNumber = invoice.internal_load_number || "";
  const invoiceNumber = `RE${loadNumber}`;
  const invoiceDate = formatDate(invoice.submitted_at || invoice.created_at || new Date());
  const amount = invoice.amount_usd || invoice.amount_cad || 0;
  const currency = invoice.amount_cad && !invoice.amount_usd ? "CAD" : "USD";

  // Get load details
  const load = invoice.load || {};
  const brokerName = invoice.broker_name || load.broker_name || "";
  const customerName = invoice.customer_name || brokerName;

  // Helper to parse "LocationName|StreetAddress" and combine with city
  const parseLocationAndAddress = (rawAddr, city) => {
    if (!rawAddr) return { name: "", address: city || "" };
    const parts = rawAddr.split("|");
    const name = parts.length > 1 ? parts[0].trim() : "";
    const street = parts.length > 1 ? parts[1].trim() : parts[0].trim();
    
    const cleanCity = city ? city.trim() : "";
    let fullStreet = street;
    if (cleanCity && !fullStreet.toLowerCase().includes(cleanCity.toLowerCase())) {
      fullStreet = fullStreet ? `${fullStreet}, ${cleanCity}` : cleanCity;
    }
    return { name, address: fullStreet };
  };

  const pickupParsed = parseLocationAndAddress(load.pickup_address, load.pickup_city);
  const deliveryParsed = parseLocationAndAddress(load.delivery_address, load.delivery_city);

  // Shipper/Consignee info (from load or defaults)
  const shipperName = load.shipper_name || pickupParsed.name || "";
  let shipperAddress = load.shipper_address || pickupParsed.address || load.pickup_city || "";

  const consigneeName = load.consignee_name || deliveryParsed.name || "";
  let consigneeAddress = load.consignee_address || deliveryParsed.address || load.delivery_city || "";

  // Dates
  const shipDate = formatDate(load.pickup_datetime);
  const deliveryDate = formatDate(load.delivery_datetime);

  // Freight details
  const goodsDesc = load.goods_description || load.commodity || "";
  const skids = load.skids || "";
  const weight = load.weight ? `${load.weight} Pounds` : "";
  const customerOrderNo = load.customer_order_number || load.load_id || "";

  // Truck/Driver info
  const trucks = invoice.trucks || load.trucks || [];
  
  // Extra charges
  const extraCharges = invoice.extra_charges || [];

  let y = PAGE_MARGIN;

  // ═══════════════════════════════════════════════════════════════════════════
  // HEADER SECTION
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Company Name
  doc.font("Helvetica-Bold")
    .fontSize(14)
    .fillColor(colors.black)
    .text(COMPANY.name, PAGE_MARGIN, y);
  
  // Company Address
  doc.font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(colors.black)
    .text(COMPANY.address, PAGE_MARGIN, y + 22);

  doc.font("Helvetica")
    .text(COMPANY.city, PAGE_MARGIN, y + 33)
    .text(COMPANY.email, PAGE_MARGIN, y + 44)
    .text(`PH : ${COMPANY.phone}`, PAGE_MARGIN, y + 55)
    .text(`Fax: `, PAGE_MARGIN, y + 66);

  // Logo image handling — prefer org's uploaded logo (base64), fallback to static file
  const logoPngPath = path.resolve(__dirname, "../../assets/logo.png");
  const logoJpgPath = path.resolve(__dirname, "../../assets/logo.jpg");
  let hasLogo = false;
  let logoSource = null; // either a Buffer (from base64) or a file path string
  const orgLogoBase64 = invoice.o_logo_url || invoice._orgLogoBase64 || options.logoUrl || null;

  if (orgLogoBase64 && orgLogoBase64.startsWith("data:image/")) {
    // Convert base64 data URL to Buffer for PDFKit
    const base64Data = orgLogoBase64.split(",")[1];
    if (base64Data) {
      logoSource = Buffer.from(base64Data, "base64");
      hasLogo = true;
    }
  } else if (fs.existsSync(logoPngPath)) {
    hasLogo = true;
    logoSource = logoPngPath;
  } else if (fs.existsSync(logoJpgPath)) {
    hasLogo = true;
    logoSource = logoJpgPath;
  }

  let headerHeight = 85;
  if (hasLogo) {
    // Logo placed top-right
    doc.image(logoSource, PAGE_WIDTH - PAGE_MARGIN - 150, y - 55, { width: 150 });
    // Place "Invoice" right-aligned BELOW the logo
    doc.font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(colors.black)
      .text("Invoice", PAGE_MARGIN, y + 80, { width: CONTENT_WIDTH, align: "right" });
    headerHeight = 110;
  } else {
    doc.font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(colors.black)
      .text("Invoice", PAGE_MARGIN, y + 10, { width: CONTENT_WIDTH, align: "right" });
  }

  y += headerHeight;
  drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 2);
  y += 15;

  // ═══════════════════════════════════════════════════════════════════════════
  // BILL TO & INVOICE DETAILS SECTION
  // ═══════════════════════════════════════════════════════════════════════════

  const billToWidth = 185;
  const billToStartX = PAGE_MARGIN + 40;
  const invoiceDetailsWidth = 250;
  const invoiceDetailsX = PAGE_WIDTH - PAGE_MARGIN - invoiceDetailsWidth;

  // Bill To Box (Dotted)
  drawDottedBox(billToStartX, y, billToWidth, 90);
  
  doc.font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(colors.black)
    .text("Bill To:", PAGE_MARGIN, y + 8);

  doc.font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(colors.black)
    .text(customerName, billToStartX + 5, y + 5, { width: billToWidth - 10 });

  doc.font("Helvetica")
    .fontSize(8)
    .fillColor(colors.black);
  
  let billToY = y + 17;
  const billToAddress = invoice.customer_address || invoice.bill_to_address || "";
  if (billToAddress) {
    doc.text(billToAddress, billToStartX + 5, billToY, { width: billToWidth - 10 });
    billToY += 24; // Address takes more space
  }
  
  doc.text("Tel:", billToStartX + 5, billToY);
  doc.text("Fax:", billToStartX + 5, billToY + 12);
  doc.text("Email:", billToStartX + 5, billToY + 24);

  // Invoice Details Box (Dotted)
  drawDottedBox(invoiceDetailsX, y, invoiceDetailsWidth, 90);

  doc.font("Helvetica")
    .fontSize(9)
    .fillColor(colors.black);

  const detailsStartY = y + 10;
  const detailsLineHeight = 15;

  doc.font("Helvetica-Bold").text("Invoice # :", invoiceDetailsX + 45, detailsStartY);
  doc.font("Helvetica").text(invoiceNumber, invoiceDetailsX + 110, detailsStartY);

  doc.font("Helvetica-Bold").text("Invoice Date :", invoiceDetailsX + 45, detailsStartY + detailsLineHeight);
  doc.font("Helvetica").text(invoiceDate, invoiceDetailsX + 110, detailsStartY + detailsLineHeight);

  const paymentTerms = invoice.payment_terms || "Net 30";
  doc.font("Helvetica-Bold").text("Terms :", invoiceDetailsX + 45, detailsStartY + detailsLineHeight * 2);
  doc.font("Helvetica").text(paymentTerms, invoiceDetailsX + 110, detailsStartY + detailsLineHeight * 2);

  doc.font("Helvetica-Bold").text("Amount :", invoiceDetailsX + 45, detailsStartY + detailsLineHeight * 3);
  doc.font("Helvetica").text(`${Number(amount).toFixed(2)} (${currency})`, invoiceDetailsX + 110, detailsStartY + detailsLineHeight * 3);

  if (invoice.scale_ticket) {
    doc.font("Helvetica-Bold").text("Scale Ticket # :", invoiceDetailsX + 45, detailsStartY + detailsLineHeight * 4);
    doc.font("Helvetica").text(invoice.scale_ticket, invoiceDetailsX + 110, detailsStartY + detailsLineHeight * 4);
  }

  y += 105;

  // ═══════════════════════════════════════════════════════════════════════════
  // ORDER INFO SECTION
  // ═══════════════════════════════════════════════════════════════════════════

  drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 1);
  y += 10;

  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.black);
  doc.text("Order Number", PAGE_MARGIN, y);
  doc.text("Customer Order #", PAGE_MARGIN + 150, y);
  doc.text("Amount", PAGE_WIDTH - PAGE_MARGIN - 150, y, { align: "right", width: 150 });

  y += 14;
  doc.font("Helvetica").fontSize(9);
  doc.text(invoiceNumber, PAGE_MARGIN, y);
  doc.text(customerOrderNo, PAGE_MARGIN + 150, y);
  doc.text(Number(amount).toFixed(2), PAGE_WIDTH - PAGE_MARGIN - 150, y, { align: "right", width: 150 });

  y += 14;

  const orderNotes = load.order_notes || load.notes || "";
  if (orderNotes) {
    doc.font("Helvetica-Bold").text("Order Notes:", PAGE_MARGIN, y);
    y += 10;
    doc.font("Helvetica").fontSize(8).fillColor(colors.black).text(orderNotes, PAGE_MARGIN, y, { width: CONTENT_WIDTH });
    y += 12;
  }

  drawDottedLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y);
  y += 5;

  // ═══════════════════════════════════════════════════════════════════════════
  // SHIPPER / CONSIGNEE SECTION
  // ═══════════════════════════════════════════════════════════════════════════

  const colWidth = CONTENT_WIDTH / 3;

  // Headers
  doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.black);
  doc.text("Shipper", PAGE_MARGIN, y);
  doc.text("Ship Date", PAGE_MARGIN + colWidth, y);
  doc.text("Consignee", PAGE_MARGIN + colWidth * 2, y);
  doc.text("Delivery Date", PAGE_MARGIN + colWidth * 2 + 60, y);

  y += 14;

  // Shipper details
  doc.font("Helvetica-Bold").fontSize(8);
  if (shipperName) {
    doc.text(shipperName, PAGE_MARGIN, y, { width: colWidth - 20 });
  }
  
  // Ship date
  doc.font("Helvetica-Bold").text(shipDate, PAGE_MARGIN + colWidth, y);

  // Consignee details
  doc.font("Helvetica-Bold");
  if (consigneeName) {
    doc.text(consigneeName, PAGE_MARGIN + colWidth * 2, y, { width: colWidth - 60 });
  }
  
  // Delivery date
  doc.font("Helvetica-Bold").text(deliveryDate, PAGE_MARGIN + colWidth * 2 + 60, y);

  y += 12;

  // Addresses
  doc.font("Helvetica").fontSize(8).fillColor(colors.black);
  if (shipperAddress) {
    doc.text(shipperAddress, PAGE_MARGIN, y, { width: colWidth - 20 });
  }
  if (consigneeAddress) {
    doc.text(consigneeAddress, PAGE_MARGIN + colWidth * 2, y, { width: colWidth - 60 });
  }

  y += 28;

  drawDottedLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y);
  y += 8;

  // ═══════════════════════════════════════════════════════════════════════════
  // FREIGHT DETAILS SECTION
  // ═══════════════════════════════════════════════════════════════════════════

  doc.font("Helvetica").fontSize(8).fillColor(colors.black);
  const labelX = PAGE_MARGIN;
  const valueX = PAGE_MARGIN + 65;
  const labelX2 = PAGE_MARGIN + 200;
  const valueX2 = PAGE_MARGIN + 250;

  doc.text("Goods Desc", labelX, y);
  doc.font("Helvetica-Bold").text(`: ${goodsDesc}`, valueX, y);
  doc.font("Helvetica");

  y += 14;
  doc.text("Skids", labelX, y);
  doc.text(`: ${skids ? skids + ' Skid' : ''}`, valueX, y);
  doc.text("Weight", labelX2, y);
  doc.text(`: ${weight}`, valueX2, y);

  y += 14;
  doc.text("Pickup #", labelX, y);
  doc.text(`: ${load.pickup_number ? String(load.pickup_number) : ""}`, valueX, y);
  doc.text("Delivery #", labelX2, y);
  doc.text(`: ${load.delivery_number ? String(load.delivery_number) : ""}`, valueX2, y);

  y += 24;

  // ═══════════════════════════════════════════════════════════════════════════
  // EXTRA CHARGES SECTION (only if there are charges)
  // ═══════════════════════════════════════════════════════════════════════════

  drawDottedLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y);
  y += 10;

  doc.font("Helvetica-Bold").fontSize(8);
  doc.text("ExtraCharge", PAGE_WIDTH / 2 - 80, y);
  doc.text("Description", PAGE_WIDTH / 2 + 50, y);

  y += 16;
  drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 1);
  y += 5;

  if (extraCharges.length > 0) {
    extraCharges.forEach(charge => {
      doc.font("Helvetica").fontSize(8);
      doc.text(charge.description || "", PAGE_WIDTH / 2 + 50, y);
      doc.text(Number(charge.amount).toFixed(2), PAGE_WIDTH / 2 - 80, y);
      y += 14;
    });
    y += 5;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // INVOICE TOTAL
  // ═══════════════════════════════════════════════════════════════════════════

  doc.font("Helvetica-Bold").fontSize(9).fillColor(colors.black);
  doc.text(`Invoice Total (${currency})`, PAGE_WIDTH - PAGE_MARGIN - 250, y, { align: "right", width: 200 });
  doc.text(Number(amount).toFixed(2), PAGE_WIDTH - PAGE_MARGIN - 80, y, { align: "right", width: 80 });

  y += 14;
  drawLine(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y, colors.black, 1);
  y += 15;

  // ═══════════════════════════════════════════════════════════════════════════
  // TRUCKS / DRIVERS SECTION
  // ═══════════════════════════════════════════════════════════════════════════

  if (trucks.length > 0) {
    drawDottedBox(PAGE_MARGIN, y, CONTENT_WIDTH, 20 + trucks.length * 25);

    doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.black);

    trucks.forEach((truck, index) => {
      const truckY = y + 12 + index * 25;

      const truckNoStr = truck.truck_number || truck.unit_number || "";
      const truckPlateStr = truck.truck_plate || truck.plate || "";
      const truckLabel = truckPlateStr ? `${truckNoStr}[${truckPlateStr}]` : truckNoStr;

      const trailerNoStr = truck.trailer_number || "";
      const trailerPlateStr = truck.trailer_plate || "";
      const trailerLabel = trailerPlateStr ? `${trailerNoStr}[${trailerPlateStr}]` : trailerNoStr;

      doc.text(`Truck No: ${truckLabel}`, PAGE_MARGIN + 10, truckY);
      doc.text(`Driver: ${truck.driver_name || ""}`, PAGE_MARGIN + 180, truckY);
      doc.text(`Trailer No: ${trailerLabel}`, PAGE_MARGIN + 380, truckY);

      if (truck.carrier) {
        doc.font("Helvetica-Bold").text(`Carrier: ${truck.carrier}`, PAGE_MARGIN + 10, truckY + 12);
      }
    });

    y += 30 + trucks.length * 25;
  } else {
    // Default truck box if no trucks provided
    drawDottedBox(PAGE_MARGIN, y, CONTENT_WIDTH, 70);
    
    doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.black);
    doc.text("Truck No: ", PAGE_MARGIN + 10, y + 15);
    doc.text("Driver: ", PAGE_MARGIN + 180, y + 15);
    doc.text("Trailer No: ", PAGE_MARGIN + 380, y + 15);

    doc.text("Carrier:", PAGE_MARGIN + 10, y + 30);

    y += 80;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // NOTES SECTION
  // ═══════════════════════════════════════════════════════════════════════════

  let notesBoxHeight = 55;
  const customNotes = invoice.notes ? invoice.notes.trim() : "";
  
  if (customNotes) {
    notesBoxHeight += 18 + doc.heightOfString(customNotes, { width: CONTENT_WIDTH - 20 });
  }

  drawBox(PAGE_MARGIN, y, CONTENT_WIDTH, notesBoxHeight);

  doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.black);
  doc.text("Notes:", PAGE_MARGIN + 10, y + 8, { underline: true });

  doc.font("Helvetica").fontSize(8);
  doc.text(`Business No # ${COMPANY.businessNo}`, PAGE_MARGIN + 10, y + 22);
  doc.text(`MC No # ${COMPANY.mcNo}`, PAGE_MARGIN + 10, y + 34);

  // Add custom notes if provided
  if (customNotes) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.black)
      .text("Additional Notes:", PAGE_MARGIN + 10, y + 48);
    doc.font("Helvetica").fontSize(8).fillColor(colors.darkGray)
      .text(customNotes, PAGE_MARGIN + 10, y + 58, { width: CONTENT_WIDTH - 20 });
  }

  doc.end();
}

/**
 * Generate invoice PDF with load data joined from database
 * @param {Object} pool - Database pool
 * @param {number} invoiceId - Invoice ID
 * @param {Object} res - Express response
 */
export async function generateInvoicePdfFromDb(invoiceId, res) {
  // Fetch invoice with all related data (and currently assigned truck/trailer/driver)
  const invoiceQuery = `
    SELECT 
      i.*,
      l.id AS load_row_id,
      l.load_id,
      l.pickup_city,
      l.pickup_address,
      l.pickup_datetime,
      l.delivery_city,
      l.delivery_address,
      l.delivery_datetime,
      c.name AS customer_name,
      c.contact_info AS customer_address,
      t.unit_number AS truck_number,
      t.plate AS truck_plate,
      tr.trailer_number AS trailer_number,
      tr.plate AS trailer_plate,
      d.full_name AS driver_name,
      o.name AS o_name,
      o.address AS o_address,
      o.city AS o_city,
      o.state AS o_state,
      o.zip AS o_zip,
      o.country AS o_country,
      o.phone AS o_phone,
      o.email AS o_email,
      o.logo_url AS o_logo_url
    FROM invoices i
    LEFT JOIN (
      SELECT DISTINCT ON (NULLIF(TRIM(internal_load_number), '')) *
      FROM loads
      WHERE NULLIF(TRIM(internal_load_number), '') IS NOT NULL
      ORDER BY NULLIF(TRIM(internal_load_number), '') ASC, id DESC
    ) l ON l.internal_load_number = i.internal_load_number
    LEFT JOIN customers c ON c.id = i.customer_id
    LEFT JOIN trucks t ON t.id = l.assigned_truck
    LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
    LEFT JOIN drivers d ON d.id = l.assigned_driver
    LEFT JOIN organizations o ON o.id = i.organization_id
    WHERE i.id = $1
  `;

  const result = await query(invoiceQuery, [invoiceId]);
  
  if (!result.rows[0]) {
    throw new Error("Invoice not found");
  }

  const invoice = result.rows[0];

  // Override COMPANY with org-specific info from the joined organizations table
  const branding = await resolveOrganizationBranding(invoice.organization_id);
  COMPANY.name = (invoice.o_name || branding.name || COMPANY.name).toUpperCase();
  COMPANY.address = invoice.o_address || branding.address || COMPANY.address;
  COMPANY.city = [invoice.o_city, invoice.o_state, invoice.o_zip, invoice.o_country].filter(Boolean).join(", ") || branding.city || COMPANY.city;
  COMPANY.phone = invoice.o_phone || branding.phone || COMPANY.phone;
  COMPANY.email = invoice.o_email || branding.email || COMPANY.email;
  // Store base64 logo separately for rendering
  const orgLogoBase64 = invoice.o_logo_url || branding.rawLogoUrl || null;
  invoice.o_logo_url = orgLogoBase64;

  // Construct nested load object for generateBrokerInvoicePdf
  invoice.load = {
    load_id: invoice.load_id,
    pickup_city: invoice.pickup_city,
    pickup_address: invoice.pickup_address,
    pickup_datetime: invoice.pickup_datetime,
    delivery_city: invoice.delivery_city,
    delivery_address: invoice.delivery_address,
    delivery_datetime: invoice.delivery_datetime,
    broker_name: invoice.broker_name
  };

  // Compile active & historical relay assignments (avoiding duplicate corrections)
  let trucks = [];
  
  // 1. Current active assignment
  if (invoice.truck_number || invoice.driver_name) {
    trucks.push({
      truck_number: invoice.truck_number,
      truck_plate: invoice.truck_plate,
      trailer_number: invoice.trailer_number,
      trailer_plate: invoice.trailer_plate,
      driver_name: invoice.driver_name
    });
  }

  // 2. Add past relay assignments (where real handoffs actually occurred)
  if (invoice.load_row_id) {
    const relayQuery = `
      SELECT 
        t.unit_number AS truck_number,
        t.plate AS truck_plate,
        tr.trailer_number,
        tr.plate AS trailer_plate,
        d.full_name AS driver_name
      FROM load_assignment_history h
      LEFT JOIN trucks t ON t.id = h.new_truck_id
      LEFT JOIN trailers tr ON tr.id = h.new_trailer_id
      LEFT JOIN drivers d ON d.id = h.new_driver_id
      WHERE h.load_id = $1
        AND h.reason LIKE 'Relay handoff at %'
      ORDER BY h.changed_at ASC
    `;
    const relayResult = await query(relayQuery, [invoice.load_row_id]);
    for (const r of relayResult.rows) {
      const exists = trucks.some(t => t.truck_number === r.truck_number && t.driver_name === r.driver_name);
      if (!exists && (r.truck_number || r.driver_name)) {
        trucks.push({
          truck_number: r.truck_number,
          truck_plate: r.truck_plate,
          trailer_number: r.trailer_number,
          trailer_plate: r.trailer_plate,
          driver_name: r.driver_name
        });
      }
    }
  }

  invoice.trucks = trucks;

  generateBrokerInvoicePdf(res, invoice);
}

/**
 * Generate invoice PDF directly from load data (no invoice record required)
 * @param {number} loadRowId - Load row ID from the loads table
 * @param {Object} res - Express response
 */
export async function generateLoadPreviewPdf(loadRowId, res) {
  const loadQuery = `
    SELECT 
      l.*,
      t.unit_number AS truck_number,
      t.plate AS truck_plate,
      tr.trailer_number AS trailer_number,
      tr.plate AS trailer_plate,
      d.full_name AS driver_name,
      c.name AS customer_name,
      c.contact_info AS customer_address,
      o.name AS o_name,
      o.address AS o_address,
      o.city AS o_city,
      o.state AS o_state,
      o.zip AS o_zip,
      o.country AS o_country,
      o.phone AS o_phone,
      o.email AS o_email,
      o.logo_url AS o_logo_url
    FROM loads l
    LEFT JOIN trucks t ON t.id = l.assigned_truck
    LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
    LEFT JOIN drivers d ON d.id = l.assigned_driver
    LEFT JOIN customers c ON c.id = l.customer_id
    LEFT JOIN organizations o ON o.id = l.organization_id
    WHERE l.id = $1
  `;

  const result = await query(loadQuery, [loadRowId]);

  if (!result.rows[0]) {
    throw new Error("Load not found");
  }

  const load = result.rows[0];

  const branding = await resolveOrganizationBranding(load.organization_id);
  COMPANY.name = (load.o_name || branding.name || COMPANY.name).toUpperCase();
  COMPANY.address = load.o_address || branding.address || COMPANY.address;
  COMPANY.city = [load.o_city, load.o_state, load.o_zip, load.o_country].filter(Boolean).join(", ") || branding.city || COMPANY.city;
  COMPANY.phone = load.o_phone || branding.phone || COMPANY.phone;
  COMPANY.email = load.o_email || branding.email || COMPANY.email;

  // Build an invoice-like object from load data for generateBrokerInvoicePdf
  const invoice = {
    internal_load_number: load.internal_load_number,
    broker_name: load.broker_name,
    customer_name: load.customer_name || load.broker_name,
    customer_address: load.customer_address || "",
    amount_usd: load.rate && load.currency === "USD" ? load.rate : null,
    amount_cad: load.rate && load.currency === "CAD" ? load.rate : null,
    submitted_at: load.invoice_submitted_at || null,
    created_at: load.created_at,
    payment_terms: "",
    notes: "",
    o_name: load.o_name || branding.name,
    o_address: load.o_address || branding.address,
    o_city: load.o_city || branding.city,
    o_state: load.o_state,
    o_zip: load.o_zip,
    o_country: load.o_country,
    o_phone: load.o_phone || branding.phone,
    o_email: load.o_email || branding.email,
    o_logo_url: load.o_logo_url || branding.rawLogoUrl || null,
    load: {
      load_id: load.load_id,
      pickup_city: load.pickup_address || load.pickup_city,
      pickup_datetime: load.pickup_datetime,
      delivery_city: load.delivery_address || load.delivery_city,
      delivery_datetime: load.delivery_datetime,
      broker_name: load.broker_name
    },
    trucks: []
  };

  // Compile truck/driver info
  if (load.truck_number || load.driver_name) {
    invoice.trucks.push({
      truck_number: load.truck_number,
      truck_plate: load.truck_plate,
      trailer_number: load.trailer_number,
      trailer_plate: load.trailer_plate,
      driver_name: load.driver_name
    });
  }

  // Add past relay assignments
  const relayQuery = `
    SELECT 
      t.unit_number AS truck_number,
      t.plate AS truck_plate,
      tr.trailer_number,
      tr.plate AS trailer_plate,
      d.full_name AS driver_name
    FROM load_assignment_history h
    LEFT JOIN trucks t ON t.id = h.new_truck_id
    LEFT JOIN trailers tr ON tr.id = h.new_trailer_id
    LEFT JOIN drivers d ON d.id = h.new_driver_id
    WHERE h.load_id = $1
      AND h.reason LIKE 'Relay handoff at %'
    ORDER BY h.changed_at ASC
  `;
  const relayResult = await query(relayQuery, [loadRowId]);
  for (const r of relayResult.rows) {
    const exists = invoice.trucks.some(t => t.truck_number === r.truck_number && t.driver_name === r.driver_name);
    if (!exists && (r.truck_number || r.driver_name)) {
      invoice.trucks.push({
        truck_number: r.truck_number,
        truck_plate: r.truck_plate,
        trailer_number: r.trailer_number,
        trailer_plate: r.trailer_plate,
        driver_name: r.driver_name
      });
    }
  }

  generateBrokerInvoicePdf(res, invoice);
}

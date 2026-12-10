import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { DEFAULT_COMPANY, getStaticLogoInfo } from "../../utils/pdfBranding.js";

const COMPANY = DEFAULT_COMPANY;

function getLogoDataUri() {
  const info = getStaticLogoInfo();
  return info.dataUri || "";
}

function fmt(n) {
  return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d) {
  if (!d) return "-";
  const dateObj = new Date(d);
  return dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function renderCustomerSoaHtml(customer, invoices, payments = [], options = {}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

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

  const comp = { ...COMPANY, ...(options.company || {}) };
  const logoUri = options.logoUri || getLogoDataUri();
  const accountNo = `CUST-${String(customer.id).padStart(4, "0")}`;
  const statementDate = today.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  const termsText = `Net ${customer.payment_terms ?? 7} Days`;

  // Aging table rows
  let agingRowsHtml = "";
  if (totalCad > 0 || totalUsd === 0) {
    agingRowsHtml += `
      <tr>
        <td class="text-left" style="padding-left: 12px; font-weight: 700; color: #1e3a8a;">CAD</td>
        <td>$${fmt(agingBuckets.current.cad)}</td>
        <td style="${agingBuckets["1-30"].cad > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["1-30"].cad)}</td>
        <td style="${agingBuckets["31-60"].cad > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["31-60"].cad)}</td>
        <td style="${agingBuckets["61-90"].cad > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["61-90"].cad)}</td>
        <td style="${agingBuckets["90+"].cad > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["90+"].cad)}</td>
        <td style="padding-right: 12px; font-weight: 800; color: #0f172a;">$${fmt(totalCad)}</td>
      </tr>`;
  }
  if (totalUsd > 0) {
    agingRowsHtml += `
      <tr>
        <td class="text-left" style="padding-left: 12px; font-weight: 700; color: #1e3a8a;">USD</td>
        <td>$${fmt(agingBuckets.current.usd)}</td>
        <td style="${agingBuckets["1-30"].usd > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["1-30"].usd)}</td>
        <td style="${agingBuckets["31-60"].usd > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["31-60"].usd)}</td>
        <td style="${agingBuckets["61-90"].usd > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["61-90"].usd)}</td>
        <td style="${agingBuckets["90+"].usd > 0 ? "color: #b91c1c; font-weight: 700;" : ""}">$${fmt(agingBuckets["90+"].usd)}</td>
        <td style="padding-right: 12px; font-weight: 800; color: #0f172a;">$${fmt(totalUsd)}</td>
      </tr>`;
  }

  // Outstanding invoices grouped by Aging Tiers matching top aging table
  const TIERS = [
    {
      id: "90+",
      label: "90+ Days Overdue",
      filter: (d) => d > 90
    },
    {
      id: "61-90",
      label: "61–90 Days Overdue",
      filter: (d) => d >= 61 && d <= 90
    },
    {
      id: "31-60",
      label: "31–60 Days Overdue",
      filter: (d) => d >= 31 && d <= 60
    },
    {
      id: "1-30",
      label: "1–30 Days Overdue",
      filter: (d) => d >= 1 && d <= 30
    },
    {
      id: "current",
      label: "Current (Not Yet Due)",
      filter: (d) => d <= 0
    }
  ];

  let invoicesRowsHtml = "";
  if (processedInvoices.length > 0) {
    invoicesRowsHtml = TIERS.map((tier) => {
      const tierInvoices = processedInvoices
        .filter((inv) => tier.filter(inv.daysPastDue))
        .sort((a, b) => new Date(a.due_date || a.created_at) - new Date(b.due_date || b.created_at));

      if (tierInvoices.length === 0) return "";

      const tierBalance = tierInvoices.reduce((sum, inv) => sum + inv.balAmt, 0);

      const rows = tierInvoices.map((inv) => {
        const isOverdue = inv.daysPastDue > 0;
        const isDueToday = inv.daysPastDue === 0;

        let badgeHtml = "";
        if (isOverdue) {
          badgeHtml = `<span class="badge badge-overdue">+${inv.daysPastDue}d</span>`;
        } else if (isDueToday) {
          badgeHtml = `<span class="badge badge-due-today">Today</span>`;
        } else {
          badgeHtml = `<span class="badge badge-current">${Math.abs(inv.daysPastDue)}d left</span>`;
        }

        const paidDisplay = inv.paidAmt > 0
          ? `$${fmt(inv.paidAmt)}`
          : `<span style="color: #94a3b8;">&mdash;</span>`;

        return `
          <tr>
            <td><strong>${inv.internal_load_number ? `RE${inv.internal_load_number}` : `#${inv.id}`}</strong></td>
            <td>${inv.load_id || "-"}</td>
            <td class="text-center">${fmtDate(inv.submitted_at || inv.created_at)}</td>
            <td class="text-center">${fmtDate(inv.due_date)}</td>
            <td class="text-center">${badgeHtml}</td>
            <td class="text-right" style="color: #64748b;">$${fmt(inv.origAmt)}</td>
            <td class="text-right" style="color: #64748b;">${paidDisplay}</td>
            <td class="text-right"><strong style="color: #0f172a; font-weight: 800;">$${fmt(inv.balAmt)}</strong></td>
          </tr>`;
      }).join("");

      return `
        <tr class="tier-header-row tier-${tier.id}">
          <td colspan="5" class="tier-title">${tier.label} <span class="tier-count">(${tierInvoices.length} ${tierInvoices.length === 1 ? "invoice" : "invoices"})</span></td>
          <td colspan="2" class="text-right" style="color: #64748b; font-size: 7.2pt; padding-right: 4px;">Subtotal:</td>
          <td class="text-right tier-subtotal"><strong>$${fmt(tierBalance)}</strong></td>
        </tr>
        ${rows}
      `;
    }).join("");
  }

  // Payment history rows
  const paymentsRowsHtml = payments.map((pmt) => {
    const isCad = Number(pmt.amount_cad || 0) > 0 || Number(pmt.amount_usd || 0) === 0;
    const currency = isCad ? "CAD" : "USD";
    const paidAmt = isCad ? Number(pmt.amount_cad || 0) : Number(pmt.amount_usd || 0);
    const feeAmt = isCad ? Number(pmt.quickpay_fee_cad || 0) : Number(pmt.quickpay_fee_usd || 0);
    let origAmt = isCad ? Number(pmt.invoice_amount_cad || 0) : Number(pmt.invoice_amount_usd || 0);
    if (origAmt === 0) origAmt = paidAmt + feeAmt;

    const methodLabel = (pmt.method || "Bank Transfer").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const methodDisplay = pmt.reference ? `${methodLabel} (${pmt.reference})` : methodLabel;

    return `
      <tr>
        <td class="text-center">${fmtDate(pmt.payment_date)}</td>
        <td><strong>${pmt.internal_load_number ? `RE${pmt.internal_load_number}` : (pmt.invoice_id ? `#${pmt.invoice_id}` : "-")}</strong></td>
        <td>${pmt.load_id || "-"}</td>
        <td class="text-center"><span class="badge badge-curr">${currency}</span></td>
        <td class="text-right">$${fmt(origAmt)}</td>
        <td class="text-right" style="${feeAmt > 0 ? "color: #b91c1c; font-weight: 600;" : ""}">$${fmt(feeAmt)}</td>
        <td class="text-right"><strong style="color: #166534;">$${fmt(paidAmt)}</strong></td>
        <td>${methodDisplay}</td>
      </tr>`;
  }).join("");

  // Balance Card UI
  let balanceCardContent = "";
  if (totalCad > 0 && totalUsd > 0) {
    balanceCardContent = `
      <div class="card-label">Total Outstanding Balance</div>
      <div class="total-amount">CAD $${fmt(totalCad)}</div>
      <div style="font-size: 13pt; font-weight: 800; color: #38bdf8; margin-top: 3px;">USD $${fmt(totalUsd)}</div>
      <div style="font-size: 7pt; color: #94a3b8; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.5px;">Dual Currency Account</div>
    `;
  } else if (totalCad > 0) {
    balanceCardContent = `
      <div class="card-label">Total Outstanding Balance</div>
      <div class="total-amount">CAD $${fmt(totalCad)}</div>
      <div style="font-size: 7.5pt; color: #94a3b8; margin-top: 4px;">USD Balance: $0.00</div>
    `;
  } else if (totalUsd > 0) {
    balanceCardContent = `
      <div class="card-label">Total Outstanding Balance</div>
      <div class="total-amount">USD $${fmt(totalUsd)}</div>
      <div style="font-size: 7.5pt; color: #94a3b8; margin-top: 4px;">CAD Balance: $0.00</div>
    `;
  } else {
    balanceCardContent = `
      <div class="card-label">Total Outstanding Balance</div>
      <div class="total-amount" style="color: #4ade80;">$0.00</div>
      <div style="font-size: 7.5pt; color: #94a3b8; margin-top: 4px;">Account In Good Standing</div>
    `;
  }

  // Invoice Totals Rows
  let invoiceTotalsRowsHtml = "";
  if (totalCad > 0 && totalUsd > 0) {
    invoiceTotalsRowsHtml = `
      <tr class="total-row">
        <td colspan="5" class="text-left">TOTAL OUTSTANDING BALANCE (CAD)</td>
        <td class="text-right" style="color: #64748b;">$${fmt(originalCadTotal)}</td>
        <td class="text-right" style="color: #64748b;">$${fmt(paidCadTotal)}</td>
        <td class="text-right" style="color: #0f172a;"><strong>$${fmt(totalCad)}</strong></td>
      </tr>
      <tr class="total-row">
        <td colspan="5" class="text-left">TOTAL OUTSTANDING BALANCE (USD)</td>
        <td class="text-right" style="color: #64748b;">$${fmt(originalUsdTotal)}</td>
        <td class="text-right" style="color: #64748b;">$${fmt(paidUsdTotal)}</td>
        <td class="text-right" style="color: #0f172a;"><strong>$${fmt(totalUsd)}</strong></td>
      </tr>
    `;
  } else if (totalCad > 0 || totalUsd === 0) {
    invoiceTotalsRowsHtml = `
      <tr class="total-row">
        <td colspan="5" class="text-left">TOTAL OUTSTANDING BALANCE (CAD)</td>
        <td class="text-right" style="color: #64748b;">$${fmt(originalCadTotal || totalCad)}</td>
        <td class="text-right" style="color: #64748b;">$${fmt(paidCadTotal)}</td>
        <td class="text-right" style="color: #0f172a;"><strong>$${fmt(totalCad)}</strong></td>
      </tr>
    `;
  } else {
    invoiceTotalsRowsHtml = `
      <tr class="total-row">
        <td colspan="5" class="text-left">TOTAL OUTSTANDING BALANCE (USD)</td>
        <td class="text-right" style="color: #64748b;">$${fmt(originalUsdTotal || totalUsd)}</td>
        <td class="text-right" style="color: #64748b;">$${fmt(paidUsdTotal)}</td>
        <td class="text-right" style="color: #0f172a;"><strong>$${fmt(totalUsd)}</strong></td>
      </tr>
    `;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Statement of Account - ${customer.name}</title>
  <style>
    @page {
      size: letter portrait;
      margin: 12mm 14mm 16mm 14mm;
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 7.5pt;
        color: #718096;
      }
      @bottom-left {
        content: "${COMPANY.name} • Confidential Statement of Account";
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 7.5pt;
        color: #718096;
      }
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 8.2pt;
      line-height: 1.35;
      color: #1e293b;
      margin: 0;
      padding: 0;
      background: #fff;
    }

    .header-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      padding-bottom: 10px;
      border-bottom: 1.5px solid #0f172a;
    }

    .brand-title {
      font-size: 15pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.3px;
      margin: 0 0 2px 0;
      text-transform: uppercase;
      line-height: 1.1;
    }

    .brand-sub {
      font-size: 8pt;
      color: #334155;
      font-weight: 500;
      line-height: 1.3;
    }

    .brand-meta {
      font-size: 7.5pt;
      color: #64748b;
      margin-top: 3px;
    }

    .doc-type {
      text-align: right;
      vertical-align: middle;
    }

    .doc-badge {
      display: inline-block;
      font-size: 6.8pt;
      font-weight: 800;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      color: #1e3a8a;
      background: #e0e7ff;
      border: 1px solid #c7d2fe;
      padding: 2px 6px;
      border-radius: 3px;
      margin-bottom: 4px;
    }

    .doc-title {
      font-size: 14pt;
      font-weight: 800;
      color: #0f172a;
      margin: 0;
      letter-spacing: 0.3px;
    }

    .summary-grid {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }

    .info-card {
      width: 32%;
      vertical-align: top;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 11px;
    }

    .balance-card {
      width: 36%;
      vertical-align: middle;
      text-align: right;
      background: #0f172a;
      color: #fff;
      border-radius: 6px;
      padding: 10px 14px;
      border: 1px solid #1e293b;
    }

    .card-label {
      font-size: 6.8pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #64748b;
      margin-bottom: 3px;
    }

    .balance-card .card-label {
      color: #94a3b8;
    }

    .card-value {
      font-size: 9.5pt;
      font-weight: 700;
      color: #0f172a;
    }

    .total-amount {
      font-size: 16pt;
      font-weight: 800;
      color: #38bdf8;
      line-height: 1.1;
      margin-top: 1px;
    }

    .aging-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      overflow: hidden;
    }

    .aging-table th {
      background: #f1f5f9;
      font-size: 7pt;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #475569;
      padding: 5px 8px;
      font-weight: 700;
      border-bottom: 1px solid #e2e8f0;
      text-align: right;
    }

    .aging-table td {
      padding: 5px 8px;
      font-size: 8pt;
      font-weight: 600;
      text-align: right;
      color: #1e293b;
    }

    .section-title {
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #1e3a8a;
      margin: 12px 0 6px 0;
      border-bottom: 1.5px solid #1e3a8a;
      padding-bottom: 3px;
    }

    table.data-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }

    table.data-table thead {
      display: table-header-group;
    }

    table.data-table tr {
      page-break-inside: avoid;
    }

    table.data-table th {
      background: #f1f5f9;
      color: #334155;
      font-size: 7.2pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      padding: 5px 6px;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
    }

    table.data-table td {
      padding: 4.5px 6px;
      font-size: 7.8pt;
      border-bottom: 1px solid #f1f5f9;
      color: #1e293b;
    }

    table.data-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }

    .text-left { text-align: left; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }

    .badge {
      display: inline-block;
      padding: 1.5px 5px;
      border-radius: 3px;
      font-size: 6.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }

    .badge-overdue {
      background: #fef2f2;
      color: #dc2626;
      border: 1px solid #fecaca;
      font-weight: 600;
    }

    .badge-due-today {
      background: #fffbeb;
      color: #d97706;
      border: 1px solid #fde68a;
      font-weight: 600;
    }

    .badge-current {
      background: #f0fdf4;
      color: #16a34a;
      border: 1px solid #bbf7d0;
      font-weight: 600;
    }

    .badge-curr {
      background: #f1f5f9;
      color: #334155;
      border: 0.5px solid #cbd5e1;
      font-weight: 700;
    }

    .tier-header-row td {
      padding: 3.5px 8px;
      font-size: 6.8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
    }

    .tier-header-row.tier-90\\+ {
      background: #fff1f2 !important;
      border-left: 3px solid #dc2626;
      color: #991b1b;
    }
    .tier-header-row.tier-61-90 {
      background: #fff1f2 !important;
      border-left: 3px solid #e11d48;
      color: #9f1239;
    }
    .tier-header-row.tier-31-60 {
      background: #fffbeb !important;
      border-left: 3px solid #f59e0b;
      color: #92400e;
    }
    .tier-header-row.tier-1-30 {
      background: #f8fafc !important;
      border-left: 3px solid #64748b;
      color: #334155;
    }
    .tier-header-row.tier-current {
      background: #f0fdf4 !important;
      border-left: 3px solid #10b981;
      color: #166534;
    }

    .tier-count {
      font-weight: 500;
      opacity: 0.85;
      font-size: 6.2pt;
    }

    .tier-subtotal {
      letter-spacing: 0;
      font-size: 6.8pt;
    }

    .total-row td {
      font-weight: 700;
      background: #f1f5f9 !important;
      border-top: 1.5px solid #94a3b8;
      border-bottom: 1.5px solid #94a3b8;
      font-size: 8.2pt;
    }

    .page-break {
      page-break-before: always;
    }

    .remittance-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-left: 4px solid #1e3a8a;
      border-radius: 5px;
      padding: 8px 12px;
      margin-top: 12px;
      font-size: 7.8pt;
      color: #334155;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .sign-block {
      margin-top: 14px;
      display: table;
      width: 100%;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .sign-cell {
      display: table-cell;
      width: 50%;
      vertical-align: top;
      font-size: 7.5pt;
      color: #64748b;
    }
  </style>
</head>
<body>

  <!-- CORPORATE HEADER -->
  <table class="header-table">
    <tr>
      <td style="vertical-align: middle; width: 60%;">
        <table style="border-collapse: collapse;">
          <tr>
            ${logoUri ? `<td style="padding-right: 12px; vertical-align: middle;">
              <img src="${logoUri}" alt="${comp.name} Logo" style="height: 52px; width: auto; display: block;" />
            </td>` : ""}
            <td style="vertical-align: middle;">
              <div class="brand-title">${comp.name}</div>
              <div class="brand-sub">${comp.address}, ${comp.city}</div>
              <div class="brand-meta">
                Phone: <strong>${comp.phone}</strong> &nbsp;|&nbsp; Email: <strong>${comp.email}</strong><br />
                MC: <strong>${comp.mcNo}</strong> &nbsp;|&nbsp; Business No (BN): <strong>${comp.businessNo}</strong>
              </div>
            </td>
          </tr>
        </table>
      </td>
      <td class="doc-type" style="vertical-align: middle; width: 40%;">
        <div class="doc-title">STATEMENT OF ACCOUNT</div>
      </td>
    </tr>
  </table>

  <!-- METADATA & TOTAL CARD -->
  <table class="summary-grid">
    <tr>
      <td class="info-card">
        <div class="card-label">Billed To</div>
        <div class="card-value">${customer.name}</div>
        <div style="color: #475569; font-size: 7.8pt; margin-top: 3px; white-space: pre-line;">
          ${customer.contact_info || customer.address || "Contact details on file"}
        </div>
      </td>
      <td style="width: 2%;"></td>
      <td class="info-card">
        <div class="card-label">Account Terms & Details</div>
        <div style="font-size: 7.8pt; color: #475569; line-height: 1.5;">
          <strong>Account No:</strong> ${accountNo}<br />
          <strong>Payment Terms:</strong> ${termsText}<br />
          <strong>Credit Limit:</strong> ${customer.credit_limit ? `$${fmt(customer.credit_limit)}` : "Standard Terms"}<br />
          <strong>Statement Date:</strong> ${statementDate}
        </div>
      </td>
      <td style="width: 2%;"></td>
      <td class="balance-card">
        ${balanceCardContent}
      </td>
    </tr>
  </table>

  <!-- AGING SUMMARY -->
  <table class="aging-table">
    <thead>
      <tr>
        <th class="text-left" style="padding-left: 12px;">Aging Currency</th>
        <th>Current</th>
        <th>1–30 Days</th>
        <th>31–60 Days</th>
        <th>61–90 Days</th>
        <th>90+ Days</th>
        <th style="padding-right: 12px;">Total Due</th>
      </tr>
    </thead>
    <tbody>
      ${agingRowsHtml}
    </tbody>
  </table>

  <!-- OUTSTANDING INVOICES -->
  <div class="section-title">Outstanding Invoices</div>
  <table class="data-table">
    <thead>
      <tr>
        <th class="text-left" style="width: 14%;">Invoice #</th>
        <th class="text-left" style="width: 13%;">Load #</th>
        <th class="text-center" style="width: 14%;">Issued</th>
        <th class="text-center" style="width: 14%;">Due Date</th>
        <th class="text-center" style="width: 15%;">Aging / Status</th>
        <th class="text-right" style="width: 10%;">Original</th>
        <th class="text-right" style="width: 10%;">Paid to Date</th>
        <th class="text-right" style="width: 10%;">Balance Due</th>
      </tr>
    </thead>
    <tbody>
      ${invoicesRowsHtml || '<tr><td colspan="8" class="text-center" style="padding: 14px; color: #64748b; font-weight: 600;">No outstanding invoices on file. Account is up to date.</td></tr>'}
      ${invoiceTotalsRowsHtml}
    </tbody>
  </table>

  ${payments.length > 0 ? `
  <!-- PAGE BREAK FOR CLEAN AUDIT TRAIL -->
  <div class="page-break"></div>

  <!-- PAYMENT & SETTLEMENT HISTORY -->
  <div class="section-title">Settlement & Payment Audit Trail</div>
  <table class="data-table">
    <thead>
      <tr>
        <th class="text-center" style="width: 12%;">Date</th>
        <th class="text-left" style="width: 14%;">Invoice #</th>
        <th class="text-left" style="width: 14%;">Load #</th>
        <th class="text-center" style="width: 8%;">Curr</th>
        <th class="text-right" style="width: 12%;">Billed Amount</th>
        <th class="text-right" style="width: 12%;">Deductions</th>
        <th class="text-right" style="width: 12%;">Amount Paid</th>
        <th class="text-left" style="width: 16%;">Payment Method & Ref</th>
      </tr>
    </thead>
    <tbody>
      ${paymentsRowsHtml}
    </tbody>
  </table>` : ""}

  <!-- REMITTANCE INSTRUCTIONS -->
  <div class="remittance-box">
    <strong>Remittance Instructions & Banking Details:</strong><br />
    Please send Interac e-Transfers or EFT payments directly to <strong>${COMPANY.remitEmail}</strong>.<br />
    Include Account Reference <strong>${accountNo}</strong> and specific invoice numbers with all payment remittances.<br />
    For ACH/Wire transfer routing numbers or billing inquiries, contact accounting at <strong>${COMPANY.phone}</strong> or <strong>${COMPANY.email}</strong>.
  </div>

  <!-- SIGN-OFF / AR CERTIFICATION -->
  <div class="sign-block">
    <div class="sign-cell">
      <div style="border-top: 1px dashed #cbd5e1; width: 85%; padding-top: 5px; margin-top: 25px;">
        <strong>Accounts Receivable Department</strong><br />
        ${COMPANY.name}
      </div>
    </div>
    <div class="sign-cell" style="text-align: right;">
      <div style="font-size: 7.2pt; color: #94a3b8; margin-top: 25px;">
        Generated from ${comp.name} on ${statementDate}<br />
        This is an official computer-generated statement of account.
      </div>
    </div>
  </div>

</body>
</html>`;
}


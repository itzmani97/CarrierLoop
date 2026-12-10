import { query } from "../../db/pool.js";

// ═══════════════════════════════════════════════════════════════
// PAYMENTS (Accounts Receivable - money received from customers)
// ═══════════════════════════════════════════════════════════════

export async function listPayments({ limit = null, page = 1, search = "", invoice_id = null } = {}) {
  let whereClauses = [];
  let params = [];
  let paramIdx = 1;

  if (invoice_id) {
    whereClauses.push(`p.invoice_id = $${paramIdx}`);
    params.push(invoice_id);
    paramIdx++;
  }

  if (search && search.trim()) {
    const searchVal = `%${search.trim().toLowerCase()}%`;
    whereClauses.push(
      `(LOWER(p.reference) LIKE $${paramIdx} OR LOWER(p.notes) LIKE $${paramIdx} OR LOWER(i.internal_load_number) LIKE $${paramIdx})`
    );
    params.push(searchVal);
    paramIdx++;
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(" AND ")}` : "";

  const countResult = await query(
    `SELECT COUNT(*)::int AS count FROM payments p LEFT JOIN invoices i ON i.id = p.invoice_id${whereSql}`,
    params
  );
  const total = countResult.rows[0]?.count || 0;

  let limitClause = "";
  if (limit && limit !== "all") {
    const numLimit = Number(limit);
    if (Number.isInteger(numLimit) && numLimit > 0) {
      limitClause = ` LIMIT $${paramIdx}`;
      params.push(numLimit);
      paramIdx++;
      const offset = (Number(page) - 1) * numLimit;
      limitClause += ` OFFSET $${paramIdx}`;
      params.push(offset);
      paramIdx++;
    }
  }

  const dataResult = await query(
    `SELECT p.*,
            i.internal_load_number,
            i.broker_name,
            c.name AS customer_name
     FROM payments p
     LEFT JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN customers c ON c.id = i.customer_id
     ${whereSql}
     ORDER BY p.payment_date DESC, p.created_at DESC
     ${limitClause}`,
    params
  );

  return {
    rows: dataResult.rows.map(mapPaymentRow),
    total,
    page: Number(page),
    pages: Math.ceil(total / Number(limit || total)) || 1
  };
}

export async function getPayment(id) {
  const result = await query(
    `SELECT p.*,
            i.internal_load_number,
            i.broker_name,
            c.name AS customer_name
     FROM payments p
     LEFT JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN customers c ON c.id = i.customer_id
     WHERE p.id = $1`,
    [id]
  );
  return result.rows[0] ? mapPaymentRow(result.rows[0]) : null;
}

export async function createPayment(data) {
  const result = await query(
    `INSERT INTO payments (invoice_id, amount_usd, amount_cad, payment_date, method, reference, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [data.invoice_id, data.amount_usd || 0, data.amount_cad || 0, data.payment_date, data.method, data.reference || null, data.notes || null]
  );
  const payment = result.rows[0];

  // Update invoice paid amounts and status
  await refreshInvoicePaidAmount(data.invoice_id);

  return mapPaymentRow(payment);
}

export async function removePayment(id) {
  const existing = await query("SELECT invoice_id FROM payments WHERE id = $1", [id]);
  await query("DELETE FROM payments WHERE id = $1", [id]);
  if (existing.rows[0]) {
    await refreshInvoicePaidAmount(existing.rows[0].invoice_id);
  }
}

export async function updatePayment(id, data) {
  const oldPaymentResult = await query("SELECT invoice_id FROM payments WHERE id = $1", [id]);
  const oldInvoiceId = oldPaymentResult.rows[0]?.invoice_id;

  const result = await query(
    `UPDATE payments
     SET invoice_id = $1, amount_usd = $2, amount_cad = $3, payment_date = $4, method = $5, reference = $6, notes = $7, updated_at = NOW()
     WHERE id = $8 RETURNING *`,
    [data.invoice_id, data.amount_usd || 0, data.amount_cad || 0, data.payment_date, data.method, data.reference || null, data.notes || null, id]
  );
  const payment = result.rows[0];

  if (payment) {
    await refreshInvoicePaidAmount(payment.invoice_id);
    if (oldInvoiceId && oldInvoiceId !== payment.invoice_id) {
      await refreshInvoicePaidAmount(oldInvoiceId);
    }
  }

  return payment ? mapPaymentRow(payment) : null;
}

async function refreshInvoicePaidAmount(invoiceId) {
  const totals = await query(
    `SELECT COALESCE(SUM(amount_usd), 0)::numeric AS total_usd,
            COALESCE(SUM(amount_cad), 0)::numeric AS total_cad
     FROM payments WHERE invoice_id = $1`,
    [invoiceId]
  );
  const paidUsd = Number(totals.rows[0]?.total_usd || 0);
  const paidCad = Number(totals.rows[0]?.total_cad || 0);

  const invoice = await query("SELECT amount_usd, amount_cad, quickpay_fee_usd, quickpay_fee_cad, status FROM invoices WHERE id = $1", [invoiceId]);
  if (!invoice.rows[0]) return;

  const inv = invoice.rows[0];
  const origUsd = Number(inv.amount_usd || 0);
  const origCad = Number(inv.amount_cad || 0);
  const feeUsd = Number(inv.quickpay_fee_usd || 0);
  const feeCad = Number(inv.quickpay_fee_cad || 0);
  
  // Invoice is fully paid when: paid_amount + quickpay_fee >= invoice_amount AND there's at least some actual payment activity
  const hasPayment = paidUsd > 0 || paidCad > 0;
  const isFullyPaid = hasPayment && (paidUsd + feeUsd) >= origUsd && (paidCad + feeCad) >= origCad && (origUsd > 0 || origCad > 0);
  const newStatus = isFullyPaid ? "Paid" : inv.status === "Paid" ? "Submitted" : inv.status;

  await query(
    `UPDATE invoices SET paid_amount_usd = $1, paid_amount_cad = $2, status = $3, updated_at = NOW() WHERE id = $4`,
    [paidUsd, paidCad, newStatus, invoiceId]
  );
}

// ═══════════════════════════════════════════════════════════════
// ACCOUNTS PAYABLE (money owed to vendors)
// ═══════════════════════════════════════════════════════════════

export async function listPayables({ limit = null, page = 1, search = "", status = null } = {}) {
  let whereClauses = [];
  let params = [];
  let paramIdx = 1;

  if (status) {
    whereClauses.push(`ap.status = $${paramIdx}`);
    params.push(status);
    paramIdx++;
  }

  if (search && search.trim()) {
    const searchVal = `%${search.trim().toLowerCase()}%`;
    whereClauses.push(
      `(LOWER(ap.vendor_name) LIKE $${paramIdx} OR LOWER(ap.description) LIKE $${paramIdx} OR LOWER(ap.reference_number) LIKE $${paramIdx} OR LOWER(ap.unit_number) LIKE $${paramIdx})`
    );
    params.push(searchVal);
    paramIdx++;
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(" AND ")}` : "";

  const countResult = await query(`SELECT COUNT(*)::int AS count FROM accounts_payable ap${whereSql}`, params);
  const total = countResult.rows[0]?.count || 0;

  let limitClause = "";
  if (limit && limit !== "all") {
    const numLimit = Number(limit);
    if (Number.isInteger(numLimit) && numLimit > 0) {
      limitClause = ` LIMIT $${paramIdx}`;
      params.push(numLimit);
      paramIdx++;
      const offset = (Number(page) - 1) * numLimit;
      limitClause += ` OFFSET $${paramIdx}`;
      params.push(offset);
      paramIdx++;
    }
  }

  const dataResult = await query(
    `SELECT ap.*
     FROM accounts_payable ap
     ${whereSql}
     ORDER BY ap.due_date ASC, ap.created_at DESC
     ${limitClause}`,
    params
  );

  return {
    rows: dataResult.rows.map(mapPayableRow),
    total,
    page: Number(page),
    pages: Math.ceil(total / Number(limit || total)) || 1
  };
}

export async function getPayable(id) {
  const result = await query("SELECT id, vendor_name, description, category, amount_usd, amount_cad, reference_number, invoice_date, due_date, status, unit_number, notes, created_at, updated_at FROM accounts_payable WHERE id = $1", [id]);
  return result.rows[0] ? mapPayableRow(result.rows[0]) : null;
}

export async function createPayable(data) {
  // Auto-detect overdue if due_date is in the past
  let status = data.status || "Pending";
  if (status === "Pending" && data.due_date) {
    const today = new Date().toISOString().slice(0, 10);
    if (data.due_date < today) status = "Overdue";
  }

  const result = await query(
    `INSERT INTO accounts_payable (vendor_name, description, category, amount_usd, amount_cad, reference_number, invoice_date, due_date, status, unit_number, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      data.vendor_name, data.description || null, data.category,
      data.amount_usd || 0, data.amount_cad || 0,
      data.reference_number || null, data.invoice_date || null,
      data.due_date, status, data.unit_number || null, data.notes || null
    ]
  );
  return mapPayableRow(result.rows[0]);
}

export async function updatePayable(id, data) {
  let status = data.status || "Pending";
  if (status === "Pending" && data.due_date) {
    const today = new Date().toISOString().slice(0, 10);
    if (data.due_date < today) status = "Overdue";
  }

  const result = await query(
    `UPDATE accounts_payable
     SET vendor_name = $1, description = $2, category = $3,
         amount_usd = $4, amount_cad = $5, reference_number = $6,
         invoice_date = $7, due_date = $8, status = $9,
         unit_number = $10, notes = $11, updated_at = NOW()
     WHERE id = $12 RETURNING *`,
    [
      data.vendor_name, data.description || null, data.category,
      data.amount_usd || 0, data.amount_cad || 0,
      data.reference_number || null, data.invoice_date || null,
      data.due_date, status, data.unit_number || null, data.notes || null, id
    ]
  );
  return result.rows[0] ? mapPayableRow(result.rows[0]) : null;
}

export async function removePayable(id) {
  await query("DELETE FROM accounts_payable WHERE id = $1", [id]);
}

// ═══════════════════════════════════════════════════════════════
// VENDOR PAYMENTS (money paid out to vendors)
// ═══════════════════════════════════════════════════════════════

export async function listVendorPayments({ limit = null, page = 1, search = "", payable_id = null } = {}) {
  let whereClauses = [];
  let params = [];
  let paramIdx = 1;

  if (payable_id) {
    whereClauses.push(`vp.payable_id = $${paramIdx}`);
    params.push(payable_id);
    paramIdx++;
  }

  if (search && search.trim()) {
    const searchVal = `%${search.trim().toLowerCase()}%`;
    whereClauses.push(
      `(LOWER(vp.reference) LIKE $${paramIdx} OR LOWER(vp.notes) LIKE $${paramIdx} OR LOWER(ap.vendor_name) LIKE $${paramIdx})`
    );
    params.push(searchVal);
    paramIdx++;
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(" AND ")}` : "";

  const countResult = await query(
    `SELECT COUNT(*)::int AS count FROM vendor_payments vp LEFT JOIN accounts_payable ap ON ap.id = vp.payable_id${whereSql}`,
    params
  );
  const total = countResult.rows[0]?.count || 0;

  let limitClause = "";
  if (limit && limit !== "all") {
    const numLimit = Number(limit);
    if (Number.isInteger(numLimit) && numLimit > 0) {
      limitClause = ` LIMIT $${paramIdx}`;
      params.push(numLimit);
      paramIdx++;
      const offset = (Number(page) - 1) * numLimit;
      limitClause += ` OFFSET $${paramIdx}`;
      params.push(offset);
      paramIdx++;
    }
  }

  const dataResult = await query(
    `SELECT vp.*, ap.vendor_name, ap.category
     FROM vendor_payments vp
     LEFT JOIN accounts_payable ap ON ap.id = vp.payable_id
     ${whereSql}
     ORDER BY vp.payment_date DESC, vp.created_at DESC
     ${limitClause}`,
    params
  );

  return {
    rows: dataResult.rows.map(mapVendorPaymentRow),
    total,
    page: Number(page),
    pages: Math.ceil(total / Number(limit || total)) || 1
  };
}

export async function createVendorPayment(data) {
  const result = await query(
    `INSERT INTO vendor_payments (payable_id, amount_usd, amount_cad, payment_date, method, reference, bank_account_id, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [data.payable_id, data.amount_usd || 0, data.amount_cad || 0, data.payment_date, data.method, data.reference || null, data.bank_account_id || null, data.notes || null]
  );
  const payment = result.rows[0];

  // Update payable status
  await refreshPayableStatus(data.payable_id);

  return mapVendorPaymentRow(payment);
}

export async function removeVendorPayment(id) {
  const existing = await query("SELECT payable_id FROM vendor_payments WHERE id = $1", [id]);
  await query("DELETE FROM vendor_payments WHERE id = $1", [id]);
  if (existing.rows[0]) {
    await refreshPayableStatus(existing.rows[0].payable_id);
  }
}

async function refreshPayableStatus(payableId) {
  const totals = await query(
    `SELECT COALESCE(SUM(amount_usd), 0)::numeric AS total_usd,
            COALESCE(SUM(amount_cad), 0)::numeric AS total_cad
     FROM vendor_payments WHERE payable_id = $1`,
    [payableId]
  );
  const paidUsd = Number(totals.rows[0]?.total_usd || 0);
  const paidCad = Number(totals.rows[0]?.total_cad || 0);

  const payable = await query("SELECT amount_usd, amount_cad, status FROM accounts_payable WHERE id = $1", [payableId]);
  if (!payable.rows[0]) return;

  const ap = payable.rows[0];
  const origUsd = Number(ap.amount_usd || 0);
  const origCad = Number(ap.amount_cad || 0);
  const isFullyPaid = paidUsd >= origUsd && paidCad >= origCad && (origUsd > 0 || origCad > 0);
  const newStatus = isFullyPaid ? "Paid" : ap.status === "Paid" ? "Pending" : ap.status;

  await query(
    `UPDATE accounts_payable SET status = $1, updated_at = NOW() WHERE id = $2`,
    [newStatus, payableId]
  );
}

// ═══════════════════════════════════════════════════════════════
// BANK ACCOUNTS
// ═══════════════════════════════════════════════════════════════

export async function listBankAccounts() {
  const result = await query("SELECT id, name, account_type, currency, opening_balance, current_balance, institution, account_number_last4, notes, is_active, created_at, updated_at FROM bank_accounts WHERE is_active = TRUE ORDER BY name ASC");
  return result.rows.map(mapBankAccountRow);
}

export async function getBankAccount(id) {
  const result = await query("SELECT id, name, account_type, currency, opening_balance, current_balance, institution, account_number_last4, notes, is_active, created_at, updated_at FROM bank_accounts WHERE id = $1", [id]);
  return result.rows[0] ? mapBankAccountRow(result.rows[0]) : null;
}

export async function createBankAccount(data) {
  const balance = data.opening_balance || 0;
  const result = await query(
    `INSERT INTO bank_accounts (name, account_type, currency, opening_balance, current_balance, institution, account_number_last4, notes)
     VALUES ($1,$2,$3,$4,$4,$5,$6,$7) RETURNING *`,
    [data.name, data.account_type, data.currency || "USD", balance, data.institution || null, data.account_number_last4 || null, data.notes || null]
  );
  return mapBankAccountRow(result.rows[0]);
}

export async function updateBankAccount(id, data) {
  const result = await query(
    `UPDATE bank_accounts SET name=$1, account_type=$2, currency=$3, institution=$4, account_number_last4=$5, notes=$6, updated_at=NOW()
     WHERE id=$7 RETURNING *`,
    [data.name, data.account_type, data.currency || "USD", data.institution || null, data.account_number_last4 || null, data.notes || null, id]
  );
  return result.rows[0] ? mapBankAccountRow(result.rows[0]) : null;
}

export async function removeBankAccount(id) {
  await query("UPDATE bank_accounts SET is_active = FALSE, updated_at = NOW() WHERE id = $1", [id]);
}

// ═══════════════════════════════════════════════════════════════
// SUMMARY / DASHBOARD DATA
// ═══════════════════════════════════════════════════════════════

export async function getArSummary() {
  const [agingRes, topDebtorsRes, totalRes, recentPaymentsRes] = await Promise.all([
    query(`
      SELECT bucket, COUNT(*)::int AS count,
        SUM(balance_usd)::numeric AS balance_usd,
        SUM(balance_cad)::numeric AS balance_cad
      FROM (
        SELECT
          CASE
            WHEN i.due_date IS NULL OR i.due_date >= CURRENT_DATE THEN 'Current'
            WHEN CURRENT_DATE - i.due_date BETWEEN 1 AND 30 THEN '1-30 Days'
            WHEN CURRENT_DATE - i.due_date BETWEEN 31 AND 60 THEN '31-60 Days'
            WHEN CURRENT_DATE - i.due_date BETWEEN 61 AND 90 THEN '61-90 Days'
            ELSE '90+ Days'
          END AS bucket,
          COALESCE(i.amount_usd,0) - COALESCE(i.paid_amount_usd,0) - COALESCE(i.quickpay_fee_usd,0) AS balance_usd,
          COALESCE(i.amount_cad,0) - COALESCE(i.paid_amount_cad,0) - COALESCE(i.quickpay_fee_cad,0) AS balance_cad
        FROM invoices i
        WHERE i.status != 'Paid'
          AND (COALESCE(i.amount_usd,0) - COALESCE(i.paid_amount_usd,0) - COALESCE(i.quickpay_fee_usd,0) > 0 OR COALESCE(i.amount_cad,0) - COALESCE(i.paid_amount_cad,0) - COALESCE(i.quickpay_fee_cad,0) > 0)
      ) sub
      GROUP BY bucket
      ORDER BY CASE bucket
        WHEN 'Current' THEN 0 WHEN '1-30 Days' THEN 1 WHEN '31-60 Days' THEN 2
        WHEN '61-90 Days' THEN 3 ELSE 4 END
    `),
    query(`
      SELECT c.id, c.name,
        COALESCE(SUM(COALESCE(i.amount_usd,0) - COALESCE(i.paid_amount_usd,0) - COALESCE(i.quickpay_fee_usd,0)), 0)::numeric AS balance_usd,
        COALESCE(SUM(COALESCE(i.amount_cad,0) - COALESCE(i.paid_amount_cad,0) - COALESCE(i.quickpay_fee_cad,0)), 0)::numeric AS balance_cad
      FROM customers c
      JOIN invoices i ON i.customer_id = c.id
      WHERE i.status != 'Paid'
      GROUP BY c.id, c.name
      ORDER BY (COALESCE(SUM(COALESCE(i.amount_usd,0) - COALESCE(i.paid_amount_usd,0) - COALESCE(i.quickpay_fee_usd,0)), 0) +
                COALESCE(SUM(COALESCE(i.amount_cad,0) - COALESCE(i.paid_amount_cad,0) - COALESCE(i.quickpay_fee_cad,0)), 0) * 0.72) DESC
      LIMIT 5
    `),
    query(`
      SELECT
        COALESCE(SUM(COALESCE(amount_usd,0) - COALESCE(paid_amount_usd,0) - COALESCE(quickpay_fee_usd,0)), 0)::numeric AS total_usd,
        COALESCE(SUM(COALESCE(amount_cad,0) - COALESCE(paid_amount_cad,0) - COALESCE(quickpay_fee_cad,0)), 0)::numeric AS total_cad
      FROM invoices WHERE status != 'Paid'
    `),
    query(`
      SELECT p.*, i.internal_load_number, c.name AS customer_name
      FROM payments p
      LEFT JOIN invoices i ON i.id = p.invoice_id
      LEFT JOIN customers c ON c.id = i.customer_id
      ORDER BY p.payment_date DESC
      LIMIT 5
    `)
  ]);

  return {
    aging: agingRes.rows.map(r => ({ bucket: r.bucket, count: r.count, balance_usd: Number(r.balance_usd), balance_cad: Number(r.balance_cad) })),
    top_debtors: topDebtorsRes.rows.map(r => ({ id: r.id, name: r.name, balance_usd: Number(r.balance_usd), balance_cad: Number(r.balance_cad) })),
    total_outstanding: { usd: Number(totalRes.rows[0]?.total_usd || 0), cad: Number(totalRes.rows[0]?.total_cad || 0) },
    recent_payments: recentPaymentsRes.rows.map(mapPaymentRow)
  };
}

export async function searchInvoices(search = "") {
  let whereClause = `WHERE i.status != 'Paid'`;
  let params = [];

  if (search && search.trim()) {
    let searchClean = search.trim().toLowerCase();
    if (searchClean.startsWith("re")) {
      searchClean = searchClean.slice(2);
    }
    const searchVal = `%${searchClean}%`;
    whereClause += ` AND LOWER(i.internal_load_number::text) LIKE $1`;
    params.push(searchVal);
  }

  const result = await query(
    `SELECT i.id, i.internal_load_number, l.load_id, i.amount_usd, i.amount_cad,
            i.paid_amount_usd, i.paid_amount_cad, i.quickpay_fee_usd, i.quickpay_fee_cad,
            i.status, i.due_date, c.name AS customer_name
     FROM invoices i
      LEFT JOIN customers c ON c.id = i.customer_id
      LEFT JOIN (
        SELECT DISTINCT ON (NULLIF(TRIM(internal_load_number), '')) *
        FROM loads
        WHERE NULLIF(TRIM(internal_load_number), '') IS NOT NULL
        ORDER BY NULLIF(TRIM(internal_load_number), '') ASC, id DESC
      ) l ON l.internal_load_number = i.internal_load_number
     ${whereClause}
     ORDER BY i.due_date ASC
     LIMIT 15`,
    params
  );

  return result.rows.map(r => ({
    id: r.id,
    display: r.internal_load_number ? `RE${r.internal_load_number}` : `#${r.id}`,
    load_id: r.load_id || null,
    customer_name: r.customer_name || null,
    amount_usd: Number(r.amount_usd || 0),
    amount_cad: Number(r.amount_cad || 0),
    paid_usd: Number(r.paid_amount_usd || 0),
    paid_cad: Number(r.paid_amount_cad || 0),
    quickpay_fee_usd: Number(r.quickpay_fee_usd || 0),
    quickpay_fee_cad: Number(r.quickpay_fee_cad || 0),
    balance_usd: Number(r.amount_usd || 0) - Number(r.paid_amount_usd || 0) - Number(r.quickpay_fee_usd || 0),
    balance_cad: Number(r.amount_cad || 0) - Number(r.paid_amount_cad || 0) - Number(r.quickpay_fee_cad || 0),
    status: r.status,
    due_date: r.due_date
  }));
}

export async function getVendorNames() {
  const result = await query(
    `SELECT DISTINCT name FROM vendors WHERE is_active = TRUE ORDER BY name ASC`
  );
  if (result.rows.length === 0) {
    // Fallback: pull from accounts_payable if vendors table is empty
    const fallback = await query(
      `SELECT DISTINCT vendor_name FROM accounts_payable WHERE vendor_name IS NOT NULL AND vendor_name != '' ORDER BY vendor_name ASC`
    );
    return fallback.rows.map(r => r.vendor_name);
  }
  return result.rows.map(r => r.name);
}

// ═══════════════════════════════════════════════════════════════
// SEARCHABLE PAYABLES (for vendor payment dropdown)
// ═══════════════════════════════════════════════════════════════

export async function searchPayables(search = "") {
  let whereClause = `WHERE ap.status IN ('Pending', 'Overdue')`;
  let params = [];

  if (search && search.trim()) {
    const searchVal = `%${search.trim().toLowerCase()}%`;
    whereClause += ` AND (LOWER(ap.vendor_name) LIKE $1 OR LOWER(ap.reference_number) LIKE $1 OR LOWER(ap.description) LIKE $1 OR LOWER(ap.unit_number) LIKE $1 OR ap.id::text = $1)`;
    params.push(searchVal);
  }

  const result = await query(
    `SELECT ap.id, ap.vendor_name, ap.category, ap.description, ap.amount_usd, ap.amount_cad, ap.reference_number, ap.due_date, ap.unit_number, ap.status,
      COALESCE(paid.total_usd, 0)::numeric AS paid_usd,
      COALESCE(paid.total_cad, 0)::numeric AS paid_cad
     FROM accounts_payable ap
     LEFT JOIN (
       SELECT payable_id, SUM(amount_usd) AS total_usd, SUM(amount_cad) AS total_cad
       FROM vendor_payments GROUP BY payable_id
     ) paid ON paid.payable_id = ap.id
     ${whereClause}
     ORDER BY ap.due_date ASC
     LIMIT 20`,
    params
  );

  return result.rows.map(r => ({
    id: r.id,
    vendor_name: r.vendor_name,
    category: r.category,
    description: r.description,
    amount_usd: Number(r.amount_usd || 0),
    amount_cad: Number(r.amount_cad || 0),
    paid_usd: Number(r.paid_usd || 0),
    paid_cad: Number(r.paid_cad || 0),
    balance_usd: Number(r.amount_usd || 0) - Number(r.paid_usd || 0),
    balance_cad: Number(r.amount_cad || 0) - Number(r.paid_cad || 0),
    reference_number: r.reference_number,
    due_date: r.due_date,
    unit_number: r.unit_number,
    status: r.status,
    display: `#${r.id} — ${r.vendor_name}${r.reference_number ? ` (${r.reference_number})` : ""}${Number(r.amount_cad || 0) > 0 ? ` C$${Number(r.amount_cad).toFixed(2)}` : Number(r.amount_usd || 0) > 0 ? ` $${Number(r.amount_usd).toFixed(2)}` : ""}`
  }));
}

// ═══════════════════════════════════════════════════════════════
// VENDOR PAYABLE STATEMENT
// ═══════════════════════════════════════════════════════════════

export async function getVendorStatement(vendorName) {
  if (!vendorName || !vendorName.trim()) return null;

  const [payablesRes, paymentsRes] = await Promise.all([
    query(
      `SELECT ap.*,
        COALESCE(paid.total_usd, 0)::numeric AS paid_usd,
        COALESCE(paid.total_cad, 0)::numeric AS paid_cad
       FROM accounts_payable ap
       LEFT JOIN (
         SELECT payable_id, SUM(amount_usd) AS total_usd, SUM(amount_cad) AS total_cad
         FROM vendor_payments GROUP BY payable_id
       ) paid ON paid.payable_id = ap.id
       WHERE LOWER(ap.vendor_name) = LOWER($1)
       ORDER BY ap.invoice_date ASC, ap.created_at ASC`,
      [vendorName.trim()]
    ),
    query(
      `SELECT vp.*, ap.vendor_name, ap.reference_number AS ap_reference
       FROM vendor_payments vp
       LEFT JOIN accounts_payable ap ON ap.id = vp.payable_id
       WHERE LOWER(ap.vendor_name) = LOWER($1)
       ORDER BY vp.payment_date ASC, vp.created_at ASC`,
      [vendorName.trim()]
    )
  ]);

  const payables = payablesRes.rows.map(r => ({
    id: r.id,
    description: r.description,
    category: r.category,
    amount_usd: Number(r.amount_usd || 0),
    amount_cad: Number(r.amount_cad || 0),
    paid_usd: Number(r.paid_usd || 0),
    paid_cad: Number(r.paid_cad || 0),
    balance_usd: Number(r.amount_usd || 0) - Number(r.paid_usd || 0),
    balance_cad: Number(r.amount_cad || 0) - Number(r.paid_cad || 0),
    reference_number: r.reference_number,
    invoice_date: r.invoice_date,
    due_date: r.due_date,
    status: r.status,
    unit_number: r.unit_number,
    notes: r.notes
  }));

  const payments = paymentsRes.rows.map(r => ({
    id: r.id,
    payable_id: r.payable_id,
    amount_usd: Number(r.amount_usd || 0),
    amount_cad: Number(r.amount_cad || 0),
    payment_date: r.payment_date,
    method: r.method,
    reference: r.reference,
    notes: r.notes
  }));

  const totalOwedUsd = payables.reduce((sum, p) => sum + p.amount_usd, 0);
  const totalOwedCad = payables.reduce((sum, p) => sum + p.amount_cad, 0);
  const totalPaidUsd = payments.reduce((sum, p) => sum + p.amount_usd, 0);
  const totalPaidCad = payments.reduce((sum, p) => sum + p.amount_cad, 0);

  return {
    vendor_name: vendorName.trim(),
    payables,
    payments,
    summary: {
      total_owed_usd: totalOwedUsd,
      total_owed_cad: totalOwedCad,
      total_paid_usd: totalPaidUsd,
      total_paid_cad: totalPaidCad,
      balance_usd: totalOwedUsd - totalPaidUsd,
      balance_cad: totalOwedCad - totalPaidCad
    }
  };
}

// ═══════════════════════════════════════════════════════════════
// QUICKPAY FEE MANAGEMENT
// ═══════════════════════════════════════════════════════════════

export async function updateQuickpayFee(invoiceId, feeUsd, feeCad) {
  // Cap fees at invoice amount to prevent negative balances
  const invRes = await query("SELECT amount_usd, amount_cad FROM invoices WHERE id = $1", [invoiceId]);
  if (invRes.rows[0]) {
    const origUsd = Number(invRes.rows[0].amount_usd || 0);
    const origCad = Number(invRes.rows[0].amount_cad || 0);
    if (origUsd > 0 && (feeUsd || 0) > origUsd) feeUsd = origUsd;
    if (origCad > 0 && (feeCad || 0) > origCad) feeCad = origCad;
  }
  
  const result = await query(
    `UPDATE invoices SET quickpay_fee_usd = $1, quickpay_fee_cad = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
    [feeUsd || 0, feeCad || 0, invoiceId]
  );
  
  if (result.rows[0]) {
    await refreshInvoicePaidAmount(invoiceId);
  }
  
  return result.rows[0] ? {
    id: result.rows[0].id,
    quickpay_fee_usd: Number(result.rows[0].quickpay_fee_usd),
    quickpay_fee_cad: Number(result.rows[0].quickpay_fee_cad),
    status: result.rows[0].status
  } : null;
}

export async function getInvoiceFees(invoiceId) {
  const result = await query(
    `SELECT quickpay_fee_usd, quickpay_fee_cad FROM invoices WHERE id = $1`,
    [invoiceId]
  );
  return result.rows[0] ? {
    quickpay_fee_usd: Number(result.rows[0].quickpay_fee_usd || 0),
    quickpay_fee_cad: Number(result.rows[0].quickpay_fee_cad || 0)
  } : null;
}

export async function getApSummary() {
  const [agingRes, topVendorsRes, totalRes, recentPaymentsRes] = await Promise.all([
    query(`
      SELECT bucket, COUNT(*)::int AS count,
        SUM(total_usd)::numeric AS total_usd,
        SUM(total_cad)::numeric AS total_cad
      FROM (
        SELECT
          CASE
            WHEN ap.due_date >= CURRENT_DATE THEN 'Current'
            WHEN CURRENT_DATE - ap.due_date BETWEEN 1 AND 30 THEN '1-30 Days'
            WHEN CURRENT_DATE - ap.due_date BETWEEN 31 AND 60 THEN '31-60 Days'
            WHEN CURRENT_DATE - ap.due_date BETWEEN 61 AND 90 THEN '61-90 Days'
            ELSE '90+ Days'
          END AS bucket,
          COALESCE(ap.amount_usd,0) AS total_usd,
          COALESCE(ap.amount_cad,0) AS total_cad
        FROM accounts_payable ap
        WHERE ap.status = 'Pending' OR ap.status = 'Overdue'
      ) sub
      GROUP BY bucket
      ORDER BY CASE bucket
        WHEN 'Current' THEN 0 WHEN '1-30 Days' THEN 1 WHEN '31-60 Days' THEN 2
        WHEN '61-90 Days' THEN 3 ELSE 4 END
    `),
    query(`
      SELECT ap.vendor_name,
        COUNT(*)::int AS invoice_count,
        COALESCE(SUM(COALESCE(ap.amount_usd,0)), 0)::numeric AS total_usd,
        COALESCE(SUM(COALESCE(ap.amount_cad,0)), 0)::numeric AS total_cad
      FROM accounts_payable ap
      WHERE ap.status = 'Pending' OR ap.status = 'Overdue'
      GROUP BY ap.vendor_name
      ORDER BY (COALESCE(SUM(COALESCE(ap.amount_usd,0)),0) + COALESCE(SUM(COALESCE(ap.amount_cad,0)),0) * 0.72) DESC
      LIMIT 5
    `),
    query(`
      SELECT
        COALESCE(SUM(COALESCE(amount_usd,0)), 0)::numeric AS total_usd,
        COALESCE(SUM(COALESCE(amount_cad,0)), 0)::numeric AS total_cad
      FROM accounts_payable WHERE status = 'Pending' OR status = 'Overdue'
    `),
    query(`
      SELECT vp.*, ap.vendor_name
      FROM vendor_payments vp
      LEFT JOIN accounts_payable ap ON ap.id = vp.payable_id
      ORDER BY vp.payment_date DESC
      LIMIT 5
    `)
  ]);

  return {
    aging: agingRes.rows.map(r => ({ bucket: r.bucket, count: r.count, total_usd: Number(r.total_usd), total_cad: Number(r.total_cad) })),
    top_vendors: topVendorsRes.rows.map(r => ({ vendor_name: r.vendor_name, invoice_count: r.invoice_count, total_usd: Number(r.total_usd), total_cad: Number(r.total_cad) })),
    total_outstanding: { usd: Number(totalRes.rows[0]?.total_usd || 0), cad: Number(totalRes.rows[0]?.total_cad || 0) },
    recent_payments: recentPaymentsRes.rows.map(mapVendorPaymentRow)
  };
}

// ═══════════════════════════════════════════════════════════════
// MAPPERS
// ═══════════════════════════════════════════════════════════════

function mapPaymentRow(row) {
  return {
    ...row,
    amount_usd: Number(row.amount_usd),
    amount_cad: Number(row.amount_cad)
  };
}

function mapPayableRow(row) {
  return {
    ...row,
    amount_usd: Number(row.amount_usd),
    amount_cad: Number(row.amount_cad)
  };
}

function mapVendorPaymentRow(row) {
  return {
    ...row,
    amount_usd: Number(row.amount_usd),
    amount_cad: Number(row.amount_cad)
  };
}

function mapBankAccountRow(row) {
  return {
    ...row,
    opening_balance: Number(row.opening_balance),
    current_balance: Number(row.current_balance)
  };
}

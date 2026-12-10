import { query } from "../../db/pool.js";

function normalizeSubmissionTarget(submittedToName) {
  if (!submittedToName) return null;
  return submittedToName.trim().toUpperCase() === "IPS" ? "factoring" : "broker";
}

function mapInvoiceRow(row) {
  return {
    ...row,
    amount_usd: row.amount_usd == null ? null : Number(row.amount_usd),
    amount_cad: row.amount_cad == null ? null : Number(row.amount_cad)
  };
}

export async function list({ limit = null, page = 1, search = "", status = "" } = {}) {
  let whereClauses = [];
  let params = [];
  let paramIdx = 1;

  if (search && search.trim()) {
    let searchClean = search.trim().toLowerCase();
    if (searchClean.startsWith("re")) {
      searchClean = searchClean.slice(2);
    }
    const searchVal = `%${searchClean}%`;
    whereClauses.push(
      `(LOWER(invoice_rows.internal_load_number) LIKE $${paramIdx}
        OR LOWER(invoice_rows.broker_name) LIKE $${paramIdx}
        OR LOWER(invoice_rows.submitted_to_name) LIKE $${paramIdx}
        OR LOWER(invoice_rows.submission_target) LIKE $${paramIdx}
        OR LOWER(invoice_rows.source) LIKE $${paramIdx})`
    );
    params.push(searchVal);
    paramIdx++;
  }

  if (status && status.trim() && status.toLowerCase() !== "all") {
    whereClauses.push(`LOWER(invoice_rows.status) = $${paramIdx}`);
    params.push(status.trim().toLowerCase());
    paramIdx++;
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(" AND ")}` : "";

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

  const querySql = `
    WITH load_invoice_rows AS (
       SELECT
         i.id,
         l.id AS load_row_id,
         NULLIF(TRIM(l.internal_load_number), '') AS internal_load_number,
         l.broker_name,
         CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'USD' THEN l.rate ELSE NULL END AS amount_usd,
         CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'CAD' THEN l.rate ELSE NULL END AS amount_cad,
         COALESCE(i.submitted_to_name, CASE WHEN l.invoice_submission_target = 'factoring' THEN 'IPS' WHEN l.invoice_submission_target = 'broker' THEN 'Broker' ELSE NULL END) AS submitted_to_name,
         COALESCE(i.submission_target, l.invoice_submission_target) AS submission_target,
         CASE WHEN i.id IS NULL THEN 'load' ELSE COALESCE(i.source, 'manual') END AS source,
         CASE WHEN i.status IS NOT NULL AND i.status != 'Draft' THEN i.status WHEN COALESCE(i.submission_target, l.invoice_submission_target) IS NOT NULL THEN 'Submitted' ELSE COALESCE(i.status, 'Draft') END AS status,
         COALESCE(i.submitted_at, l.invoice_submitted_at) AS submitted_at,
         i.due_date,
         COALESCE(i.customer_id, l.customer_id) AS customer_id,
         c.name AS customer_name,
         COALESCE(i.invoice_type, 'broker') AS invoice_type,
         i.version,
         COALESCE(i.updated_at, l.updated_at, l.created_at) AS updated_at,
         COALESCE(i.created_at, l.created_at) AS created_at
       FROM (
          SELECT DISTINCT ON (NULLIF(TRIM(internal_load_number), '')) *
          FROM loads
          WHERE NULLIF(TRIM(internal_load_number), '') IS NOT NULL
          ORDER BY NULLIF(TRIM(internal_load_number), '') ASC, id DESC
        ) l
        LEFT JOIN invoices i
          ON i.internal_load_number = l.internal_load_number
        LEFT JOIN customers c ON c.id = COALESCE(i.customer_id, l.customer_id)
      ),
      imported_only_rows AS (
        SELECT
          i.id,
          NULL::int AS load_row_id,
          i.internal_load_number,
          i.broker_name,
          i.amount_usd,
          i.amount_cad,
          i.submitted_to_name,
          i.submission_target,
          COALESCE(i.source, 'imported') AS source,
          i.status,
          i.submitted_at,
          i.due_date,
          i.customer_id,
          c.name AS customer_name,
          COALESCE(i.invoice_type, 'broker') AS invoice_type,
          i.version,
          i.updated_at,
          i.created_at
        FROM invoices i
        LEFT JOIN customers c ON c.id = i.customer_id
        WHERE NOT EXISTS (
          SELECT 1
          FROM loads l
          WHERE NULLIF(TRIM(l.internal_load_number), '') = i.internal_load_number
        )
      )
     SELECT *, COUNT(*) OVER()::int AS total_count
     FROM (
       SELECT * FROM load_invoice_rows
       UNION ALL
       SELECT * FROM imported_only_rows
     ) invoice_rows
     ${whereSql}
     ORDER BY
       CASE WHEN internal_load_number ~ '^[0-9]+$' THEN internal_load_number::bigint END DESC NULLS LAST,
       internal_load_number DESC,
       created_at DESC,
       id DESC
     ${limitClause}
  `;

  const result = await query(querySql, params);
  const total = result.rows[0]?.total_count || 0;
  const pages = limit && limit !== "all" ? Math.ceil(total / Number(limit)) : 1;

  return {
    rows: result.rows.map(mapInvoiceRow),
    total,
    page: Number(page),
    pages: pages || 1
  };
}

export async function get(id) {
  const result = await query(`SELECT id, internal_load_number, broker_name, amount_usd, amount_cad, submitted_to_name, submission_target, source, status, submitted_at, due_date, customer_id, paid_amount_usd, paid_amount_cad, quickpay_fee_usd, quickpay_fee_cad, invoice_type, service_type, service_description, vehicle_unit, vehicle_vin, currency, tax_rate, discount_amount, notes, version, created_at, updated_at FROM invoices WHERE id = $1`, [id]);
  const invoice = result.rows[0];
  if (!invoice) return { rows: [] };
  // Attach line items for service invoices
  if (invoice.invoice_type === 'service') {
    const itemsResult = await query(`SELECT * FROM service_invoice_items WHERE invoice_id = $1 ORDER BY sort_order, id`, [id]);
    invoice.items = itemsResult.rows.map(r => ({ ...r, quantity: Number(r.quantity), unit_price: Number(r.unit_price), amount: Number(r.amount) }));
  }
  return {
    rows: [mapInvoiceRow(invoice)]
  };
}

export async function getMeta() {
  const result = await query(
    `SELECT COALESCE(MAX(CASE WHEN internal_load_number ~ '^[0-9]+$' THEN internal_load_number::bigint END), 0) + 1 AS next_internal_load_number
     FROM invoices`
  );

  return {
    next_internal_load_number: String(result.rows[0]?.next_internal_load_number || 1)
  };
}

export async function create(data) {
  let internalLoadNumber = data.internal_load_number;
  if (!internalLoadNumber) {
    const error = new Error("Internal load number is required");
    error.status = 400;
    throw error;
  }
  internalLoadNumber = String(internalLoadNumber).trim();
  if (internalLoadNumber.toUpperCase().startsWith("RE")) {
    internalLoadNumber = internalLoadNumber.slice(2);
  }
  const existingCheck = await query("SELECT id FROM invoices WHERE internal_load_number = $1", [internalLoadNumber]);
  if (existingCheck.rows.length > 0) {
    const error = new Error(`Invoice with number "RE${internalLoadNumber}" already exists.`);
    error.status = 400;
    throw error;
  }
  const submissionTarget = data.submission_target || normalizeSubmissionTarget(data.submitted_to_name);
  const submittedToName =
    data.submitted_to_name ||
    (submissionTarget === "factoring" ? "IPS" : submissionTarget === "broker" ? "Broker" : null);

  let status = data.status || "Draft";
  if (submissionTarget && status === "Draft") {
    status = "Submitted";
  }
  const customerId = data.customer_id || null;
  const submittedAt = data.submitted_at || (status !== "Draft" ? new Date().toISOString() : null);
  
  let dueDate = data.due_date || null;
  if (!dueDate && status !== "Draft" && customerId) {
    const custRes = await query("SELECT payment_terms FROM customers WHERE id = $1", [customerId]);
    const terms = custRes.rows[0]?.payment_terms || 30;
    const subDate = submittedAt ? new Date(submittedAt) : new Date();
    subDate.setDate(subDate.getDate() + terms);
    dueDate = subDate.toISOString().slice(0, 10);
  }

  const invoiceType = data.invoice_type || 'broker';

  const result = await query(
    `INSERT INTO invoices (
       internal_load_number,
       broker_name,
       amount_usd,
       amount_cad,
       submitted_to_name,
       submission_target,
       status,
       submitted_at,
       due_date,
       customer_id,
       invoice_type,
       service_type,
       service_description,
       vehicle_unit,
       vehicle_vin,
       currency,
       tax_rate,
       discount_amount,
       notes,
       updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, NOW())
     ON CONFLICT (internal_load_number)
     DO UPDATE SET
       broker_name = EXCLUDED.broker_name,
       amount_usd = EXCLUDED.amount_usd,
       amount_cad = EXCLUDED.amount_cad,
       submitted_to_name = EXCLUDED.submitted_to_name,
       submission_target = EXCLUDED.submission_target,
       status = EXCLUDED.status,
       submitted_at = EXCLUDED.submitted_at,
       due_date = EXCLUDED.due_date,
       customer_id = EXCLUDED.customer_id,
       invoice_type = EXCLUDED.invoice_type,
       service_type = EXCLUDED.service_type,
       service_description = EXCLUDED.service_description,
       vehicle_unit = EXCLUDED.vehicle_unit,
       vehicle_vin = EXCLUDED.vehicle_vin,
       currency = EXCLUDED.currency,
       tax_rate = EXCLUDED.tax_rate,
       discount_amount = EXCLUDED.discount_amount,
       notes = EXCLUDED.notes,
       updated_at = NOW()
     RETURNING id`,
    [
      internalLoadNumber,
      data.broker_name || null,
      data.amount_usd ?? null,
      data.amount_cad ?? null,
      submittedToName,
      submissionTarget,
      status,
      submittedAt,
      dueDate,
      customerId,
      invoiceType,
      data.service_type || null,
      data.service_description || null,
      data.vehicle_unit || null,
      data.vehicle_vin || null,
      data.currency || null,
      data.tax_rate || 0,
      data.discount_amount || 0,
      data.notes || null
    ]
  );

  const invoiceId = result.rows[0].id;

  // Save line items for service invoices
  if (invoiceType === 'service' && data.items && data.items.length > 0) {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      await query(
        `INSERT INTO service_invoice_items (invoice_id, category, description, quantity, unit_price, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [invoiceId, item.category || 'labour', item.description, item.quantity || 1, item.unit_price || 0, item.sort_order ?? i]
      );
    }
  }

  return get(invoiceId);
}

export async function update(id, data) {
  let internalLoadNumber = data.internal_load_number;
  if (internalLoadNumber) {
    internalLoadNumber = String(internalLoadNumber).trim();
    if (internalLoadNumber.toUpperCase().startsWith("RE")) {
      internalLoadNumber = internalLoadNumber.slice(2);
    }
  }
  const submissionTarget = data.submission_target || normalizeSubmissionTarget(data.submitted_to_name);
  const submittedToName =
    data.submitted_to_name ||
    (submissionTarget === "factoring" ? "IPS" : submissionTarget === "broker" ? "Broker" : null);

  let status = data.status || "Draft";
  if (submissionTarget && status === "Draft") {
    status = "Submitted";
  }
  const customerId = data.customer_id || null;
  const submittedAt = data.submitted_at || (status !== "Draft" ? new Date().toISOString() : null);
  
  let dueDate = data.due_date || null;
  if (!dueDate && status !== "Draft" && customerId) {
    const custRes = await query("SELECT payment_terms FROM customers WHERE id = $1", [customerId]);
    const terms = custRes.rows[0]?.payment_terms || 30;
    const subDate = submittedAt ? new Date(submittedAt) : new Date();
    subDate.setDate(subDate.getDate() + terms);
    dueDate = subDate.toISOString().slice(0, 10);
  }

  const verCheck = await checkInvoiceVersion(id, data.version);
  if (verCheck === null) return null;

  const invoiceType = data.invoice_type || 'broker';

  const result = await query(
    `UPDATE invoices
     SET internal_load_number = $1,
         broker_name = $2,
         amount_usd = $3,
         amount_cad = $4,
         submitted_to_name = $5,
         submission_target = $6,
         status = $7,
         submitted_at = $8,
         due_date = $9,
         customer_id = $10,
         invoice_type = $11,
         service_type = $12,
         service_description = $13,
         vehicle_unit = $14,
         vehicle_vin = $15,
         currency = $16,
         tax_rate = $17,
         discount_amount = $18,
         notes = $19,
         version = version + 1,
         updated_at = NOW()
     WHERE id = $20
     RETURNING id`,
    [
      internalLoadNumber,
      data.broker_name || null,
      data.amount_usd ?? null,
      data.amount_cad ?? null,
      submittedToName,
      submissionTarget,
      status,
      submittedAt,
      dueDate,
      customerId,
      invoiceType,
      data.service_type || null,
      data.service_description || null,
      data.vehicle_unit || null,
      data.vehicle_vin || null,
      data.currency || null,
      data.tax_rate || 0,
      data.discount_amount || 0,
      data.notes || null,
      id
    ]
  );

  if (!result.rows[0]) return null;

  // Replace line items for service invoices
  if (invoiceType === 'service' && data.items) {
    await query(`DELETE FROM service_invoice_items WHERE invoice_id = $1`, [id]);
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      await query(
        `INSERT INTO service_invoice_items (invoice_id, category, description, quantity, unit_price, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, item.category || 'labour', item.description, item.quantity || 1, item.unit_price || 0, item.sort_order ?? i]
      );
    }
  }

  return get(id);
}

/**
 * Check version for optimistic locking. Throws 409 on mismatch, returns true if ok.
 */
async function checkInvoiceVersion(id, version) {
  if (version == null) return true;
  const ver = Number(version);
  if (Number.isNaN(ver)) return true;
  const res = await query("SELECT version FROM invoices WHERE id = $1", [id]);
  if (res.rows.length === 0) return null;
  if (Number(res.rows[0].version) !== ver) {
    const err = new Error("This record has been modified by another user. Please reload.");
    err.status = 409;
    throw err;
  }
  return true;
}

export async function remove(id) {
  await query(`DELETE FROM invoices WHERE id = $1`, [id]);
}

export async function getARSummary() {
  const [invoicesRes, agingRes, topDebtorsRes] = await Promise.all([
    query(`
      SELECT status, 
        COUNT(*)::int AS count,
        COALESCE(SUM(amount_usd), 0)::numeric AS total_usd,
        COALESCE(SUM(amount_cad), 0)::numeric AS total_cad
      FROM invoices
      GROUP BY status
    `),
    query(`
      SELECT 
        CASE 
          WHEN due_date IS NULL OR due_date >= CURRENT_DATE THEN 'Current'
          WHEN CURRENT_DATE - due_date BETWEEN 1 AND 30 THEN '0-30 Days'
          WHEN CURRENT_DATE - due_date BETWEEN 31 AND 60 THEN '31-60 Days'
          WHEN CURRENT_DATE - due_date BETWEEN 61 AND 90 THEN '61-90 Days'
          ELSE '90+ Days'
        END AS aging_bucket,
        COALESCE(SUM(amount_usd), 0)::numeric AS total_usd,
        COALESCE(SUM(amount_cad), 0)::numeric AS total_cad,
        COUNT(*)::int AS count
      FROM invoices
      WHERE status != 'Paid'
      GROUP BY aging_bucket
    `),
    query(`
      SELECT c.id, c.name,
        COALESCE(SUM(i.amount_usd), 0)::numeric AS outstanding_usd,
        COALESCE(SUM(i.amount_cad), 0)::numeric AS outstanding_cad
      FROM customers c
      JOIN invoices i ON i.customer_id = c.id
      WHERE i.status != 'Paid'
      GROUP BY c.id, c.name
      ORDER BY (COALESCE(SUM(i.amount_usd), 0) + COALESCE(SUM(i.amount_cad), 0) * 0.72) DESC
      LIMIT 5
    `)
  ]);

  const outstandingRes = await query(`
    SELECT 
      COALESCE(SUM(amount_usd), 0)::numeric AS outstanding_usd,
      COALESCE(SUM(amount_cad), 0)::numeric AS outstanding_cad
    FROM invoices
    WHERE status != 'Paid'
  `);

  return {
    status_summary: invoicesRes.rows.map(row => ({
      status: row.status,
      count: row.count,
      total_usd: Number(row.total_usd),
      total_cad: Number(row.total_cad)
    })),
    aging_summary: agingRes.rows.map(row => ({
      bucket: row.aging_bucket,
      count: row.count,
      total_usd: Number(row.total_usd),
      total_cad: Number(row.total_cad)
    })),
    top_debtors: topDebtorsRes.rows.map(row => ({
      id: row.id,
      name: row.name,
      outstanding_usd: Number(row.outstanding_usd),
      outstanding_cad: Number(row.outstanding_cad)
    })),
    total_outstanding: {
      usd: Number(outstandingRes.rows[0]?.outstanding_usd || 0),
      cad: Number(outstandingRes.rows[0]?.outstanding_cad || 0)
    }
  };
}

import { query, withTransaction } from "../../db/pool.js";

export async function lookup() {
  const result = await query(`
    SELECT id, name
    FROM customers
    ORDER BY name ASC
  `);
  return {
    rows: result.rows
  };
}

export async function list() {
  const result = await query(`
    SELECT c.*,
      COALESCE(r.revenue_ytd_usd, 0)::numeric AS revenue_ytd_usd,
      COALESCE(r.revenue_ytd_cad, 0)::numeric AS revenue_ytd_cad,
      COALESCE(o.outstanding_usd, 0)::numeric AS outstanding_usd,
      COALESCE(o.outstanding_cad, 0)::numeric AS outstanding_cad
    FROM customers c
    LEFT JOIN (
      SELECT customer_id,
        SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'USD' THEN rate ELSE 0 END) AS revenue_ytd_usd,
        SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'CAD' THEN rate ELSE 0 END) AS revenue_ytd_cad
      FROM loads
      WHERE stage IN ('Delivered', 'invoiced') 
        AND pickup_datetime >= DATE_TRUNC('year', NOW())
      GROUP BY customer_id
    ) r ON r.customer_id = c.id
    LEFT JOIN (
      SELECT customer_id,
        SUM(COALESCE(amount_usd, 0)) AS outstanding_usd,
        SUM(COALESCE(amount_cad, 0)) AS outstanding_cad
      FROM invoices
      WHERE status != 'Paid'
      GROUP BY customer_id
    ) o ON o.customer_id = c.id
    ORDER BY c.name ASC
  `);
  return {
    rows: result.rows.map(row => ({
      ...row,
      revenue_ytd_usd: Number(row.revenue_ytd_usd),
      revenue_ytd_cad: Number(row.revenue_ytd_cad),
      outstanding_usd: Number(row.outstanding_usd),
      outstanding_cad: Number(row.outstanding_cad),
      credit_limit: Number(row.credit_limit)
    }))
  };
}

export async function get(id) {
  const result = await query(`
    SELECT c.*,
      COALESCE(r.revenue_ytd_usd, 0)::numeric AS revenue_ytd_usd,
      COALESCE(r.revenue_ytd_cad, 0)::numeric AS revenue_ytd_cad,
      COALESCE(o.outstanding_usd, 0)::numeric AS outstanding_usd,
      COALESCE(o.outstanding_cad, 0)::numeric AS outstanding_cad
    FROM customers c
    LEFT JOIN (
      SELECT customer_id,
        SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'USD' THEN rate ELSE 0 END) AS revenue_ytd_usd,
        SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'CAD' THEN rate ELSE 0 END) AS revenue_ytd_cad
      FROM loads
      WHERE stage IN ('Delivered', 'invoiced') 
        AND pickup_datetime >= DATE_TRUNC('year', NOW())
      GROUP BY customer_id
    ) r ON r.customer_id = c.id
    LEFT JOIN (
      SELECT customer_id,
        SUM(COALESCE(amount_usd, 0)) AS outstanding_usd,
        SUM(COALESCE(amount_cad, 0)) AS outstanding_cad
      FROM invoices
      WHERE status != 'Paid'
      GROUP BY customer_id
    ) o ON o.customer_id = c.id
    WHERE c.id = $1
  `, [id]);
  
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    ...row,
    revenue_ytd_usd: Number(row.revenue_ytd_usd),
    revenue_ytd_cad: Number(row.revenue_ytd_cad),
    outstanding_usd: Number(row.outstanding_usd),
    outstanding_cad: Number(row.outstanding_cad),
    credit_limit: Number(row.credit_limit)
  };
}

export async function create(data) {
  const result = await query(`
    INSERT INTO customers (
      name, contact_info, address, payment_terms, credit_limit, insurance_requirements, claims_history
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id
  `, [
    data.name,
    data.contact_info || null,
    data.address || null,
    data.payment_terms ?? 30,
    data.credit_limit ?? 0,
    data.insurance_requirements || null,
    data.claims_history || null
  ]);
  return get(result.rows[0].id);
}

export async function update(id, data) {
  const result = await query(`
    UPDATE customers
    SET name = $1,
        contact_info = $2,
        address = $3,
        payment_terms = $4,
        credit_limit = $5,
        insurance_requirements = $6,
        claims_history = $7,
        updated_at = NOW()
    WHERE id = $8
    RETURNING id
  `, [
    data.name,
    data.contact_info || null,
    data.address || null,
    data.payment_terms ?? 30,
    data.credit_limit ?? 0,
    data.insurance_requirements || null,
    data.claims_history || null,
    id
  ]);
  
  if (!result.rows[0]) return null;
  return get(id);
}

export async function remove(id) {
  await query(`DELETE FROM customers WHERE id = $1`, [id]);
}

export async function getOutstandingInvoices(customerId) {
  const result = await query(`
    SELECT i.*, l.internal_load_number, l.load_id, l.delivery_datetime
    FROM invoices i
    LEFT JOIN (
      SELECT DISTINCT ON (NULLIF(TRIM(internal_load_number), '')) *
      FROM loads
      WHERE NULLIF(TRIM(internal_load_number), '') IS NOT NULL
      ORDER BY NULLIF(TRIM(internal_load_number), '') ASC, id DESC
    ) l ON l.internal_load_number = i.internal_load_number
    WHERE i.customer_id = $1
      AND LOWER(COALESCE(i.status, '')) NOT IN ('paid', 'closed', 'cancelled', 'void')
      AND (
        (COALESCE(i.amount_usd, 0) - COALESCE(i.paid_amount_usd, 0) > 0.005)
        OR
        (COALESCE(i.amount_cad, 0) - COALESCE(i.paid_amount_cad, 0) > 0.005)
      )
    ORDER BY i.due_date ASC NULLS LAST
  `, [customerId]);
  return result.rows.map(row => ({
    ...row,
    amount_usd: Number(row.amount_usd || 0),
    amount_cad: Number(row.amount_cad || 0),
    paid_amount_usd: Number(row.paid_amount_usd || 0),
    paid_amount_cad: Number(row.paid_amount_cad || 0)
  }));
}

export async function getPaymentHistory(customerId) {
  const result = await query(`
    SELECT p.*, i.internal_load_number, i.broker_name,
           i.amount_usd AS invoice_amount_usd, i.amount_cad AS invoice_amount_cad,
           i.quickpay_fee_usd, i.quickpay_fee_cad,
           l.load_id
    FROM payments p
    LEFT JOIN invoices i ON i.id = p.invoice_id
    LEFT JOIN (
      SELECT DISTINCT ON (NULLIF(TRIM(internal_load_number), '')) *
      FROM loads
      WHERE NULLIF(TRIM(internal_load_number), '') IS NOT NULL
      ORDER BY NULLIF(TRIM(internal_load_number), '') ASC, id DESC
    ) l ON l.internal_load_number = i.internal_load_number
    WHERE i.customer_id = $1
    ORDER BY p.payment_date DESC
    LIMIT 50
  `, [customerId]);
  return result.rows.map(row => ({
    ...row,
    amount_usd: Number(row.amount_usd || 0),
    amount_cad: Number(row.amount_cad || 0),
    invoice_amount_usd: Number(row.invoice_amount_usd || 0),
    invoice_amount_cad: Number(row.invoice_amount_cad || 0),
    quickpay_fee_usd: Number(row.quickpay_fee_usd || 0),
    quickpay_fee_cad: Number(row.quickpay_fee_cad || 0)
  }));
}

export async function merge(sourceId, targetId) {
  return withTransaction(async (client) => {
    const sourceRes = await client.query("SELECT * FROM customers WHERE id = $1", [sourceId]);
    const targetRes = await client.query("SELECT * FROM customers WHERE id = $1", [targetId]);
    
    if (sourceRes.rows.length === 0) {
      throw new Error("Source customer not found");
    }
    if (targetRes.rows.length === 0) {
      throw new Error("Target customer not found");
    }
    
    const source = sourceRes.rows[0];
    const target = targetRes.rows[0];
    
    const mergeText = (targetVal, sourceVal) => {
      const t = (targetVal || "").trim();
      const s = (sourceVal || "").trim();
      if (!s) return t || null;
      if (!t) return s || null;
      if (t === s) return t;
      return `${t}\n\n[Merged from ${source.name}]:\n${s}`;
    };
    
    const contactInfo = mergeText(target.contact_info, source.contact_info);
    const address = mergeText(target.address, source.address);
    const insuranceRequirements = mergeText(target.insurance_requirements, source.insurance_requirements);
    const claimsHistory = mergeText(target.claims_history, source.claims_history);
    
    const creditLimit = Math.max(Number(target.credit_limit || 0), Number(source.credit_limit || 0));
    const paymentTerms = target.payment_terms !== 30 ? target.payment_terms : source.payment_terms;
    
    await client.query(`
      UPDATE customers
      SET contact_info = $1,
          address = $2,
          insurance_requirements = $3,
          claims_history = $4,
          credit_limit = $5,
          payment_terms = $6,
          updated_at = NOW()
      WHERE id = $7
    `, [contactInfo, address, insuranceRequirements, claimsHistory, creditLimit, paymentTerms, targetId]);
    
    await client.query(`
      UPDATE loads
      SET customer_id = $1,
          broker_name = $2,
          updated_at = NOW()
      WHERE customer_id = $3 OR LOWER(TRIM(broker_name)) = LOWER(TRIM($4))
    `, [targetId, target.name, sourceId, source.name]);
    
    await client.query(`
      UPDATE invoices
      SET customer_id = $1,
          broker_name = $2,
          updated_at = NOW()
      WHERE customer_id = $3 OR LOWER(TRIM(broker_name)) = LOWER(TRIM($4))
    `, [targetId, target.name, sourceId, source.name]);
    
    await client.query("DELETE FROM customers WHERE id = $1", [sourceId]);
    
    return { success: true };
  });
}


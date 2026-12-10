import { query } from "../../db/pool.js";

export async function list(limit = null) {
  const limitClause = Number.isInteger(limit) ? "LIMIT $1" : "";
  const params = Number.isInteger(limit) ? [limit] : [];
  const result = await query(`
    SELECT id, category, amount, date, unit_number, description, created_at, updated_at FROM expenses
    ORDER BY date DESC, created_at DESC
    ${limitClause}
  `, params);

  return {
    rows: result.rows.map(row => ({
      ...row,
      amount: Number(row.amount)
    }))
  };
}

export async function get(id) {
  const result = await query(`SELECT id, category, amount, date, unit_number, description, created_at, updated_at FROM expenses WHERE id = $1`, [id]);
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    ...row,
    amount: Number(row.amount)
  };
}

export async function create(data) {
  if (data.category === "Maintenance") {
    const vendorName = data.vendor_name?.trim() || null;
    const currency = data.currency || "CAD";
    const isCAD = currency === "CAD";
    const result = await query(`
      INSERT INTO maintenance_records (service_date, unit_number, total_amount, description, odometer, vendor_name, currency)
      VALUES ($1, $2, $3, $4, NULL, $5, $6)
      RETURNING id, service_date, unit_number, total_amount, description, vendor_name, currency, created_at, updated_at
    `, [
      data.date,
      data.unit_number,
      data.amount,
      data.description || null,
      vendorName,
      currency
    ]);
    const row = result.rows[0];

    // Auto-create AP entry if vendor_name provided
    let payableId = null;
    if (vendorName && Number(row.total_amount) > 0) {
      const dueDate = new Date(data.date);
      dueDate.setDate(dueDate.getDate() + 30);
      const apResult = await query(`
        INSERT INTO accounts_payable (vendor_name, description, category, amount_usd, amount_cad, reference_number, invoice_date, due_date, status, unit_number)
        VALUES ($1, $2, 'Maintenance', $3, $4, $5, $6, $7, 'Pending', $8)
        RETURNING id
      `, [
        vendorName,
        data.description || `Maintenance - Unit ${data.unit_number}`,
        isCAD ? 0 : Number(data.amount),
        isCAD ? Number(data.amount) : 0,
        `MAINT-${row.id}`,
        data.date,
        dueDate.toISOString().slice(0, 10),
        data.unit_number
      ]);
      payableId = apResult.rows[0]?.id;
      if (payableId) {
        await query(`UPDATE maintenance_records SET payable_id = $1, updated_at = NOW() WHERE id = $2`, [payableId, row.id]);
      }
    }

    return {
      id: row.id,
      category: "Maintenance",
      amount: Number(row.total_amount),
      date: row.service_date,
      unit_number: row.unit_number,
      description: row.description,
      vendor_name: row.vendor_name,
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }

  const result = await query(`
    INSERT INTO expenses (category, amount, date, unit_number, description)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id
  `, [
    data.category,
    data.amount,
    data.date,
    data.unit_number,
    data.description || null
  ]);

  return get(result.rows[0].id);
}

export async function update(id, data) {
  if (data.category === "Maintenance") {
    // Delete the expense record
    await query(`DELETE FROM expenses WHERE id = $1`, [id]);

    const vendorName = data.vendor_name?.trim() || null;
    const currency = data.currency || "CAD";
    const isCAD = currency === "CAD";
    // Insert into maintenance_records instead
    const result = await query(`
      INSERT INTO maintenance_records (service_date, unit_number, total_amount, description, odometer, vendor_name, currency)
      VALUES ($1, $2, $3, $4, NULL, $5, $6)
      RETURNING id, service_date, unit_number, total_amount, description, vendor_name, currency, created_at, updated_at
    `, [
      data.date,
      data.unit_number,
      data.amount,
      data.description || null,
      vendorName,
      currency
    ]);
    const row = result.rows[0];

    // Auto-create AP entry if vendor_name provided
    if (vendorName && Number(row.total_amount) > 0) {
      const dueDate = new Date(data.date);
      dueDate.setDate(dueDate.getDate() + 30);
      const apResult = await query(`
        INSERT INTO accounts_payable (vendor_name, description, category, amount_usd, amount_cad, reference_number, invoice_date, due_date, status, unit_number)
        VALUES ($1, $2, 'Maintenance', $3, $4, $5, $6, $7, 'Pending', $8)
        RETURNING id
      `, [
        vendorName,
        data.description || `Maintenance - Unit ${data.unit_number}`,
        isCAD ? 0 : Number(data.amount),
        isCAD ? Number(data.amount) : 0,
        `MAINT-${row.id}`,
        data.date,
        dueDate.toISOString().slice(0, 10),
        data.unit_number
      ]);
      const apId = apResult.rows[0]?.id;
      if (apId) await query(`UPDATE maintenance_records SET payable_id = $1, updated_at = NOW() WHERE id = $2`, [apId, row.id]);
    }

    return {
      id: row.id,
      category: "Maintenance",
      amount: Number(row.total_amount),
      date: row.service_date,
      unit_number: row.unit_number,
      description: row.description,
      vendor_name: row.vendor_name,
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }

  const result = await query(`
    UPDATE expenses
    SET category = $1,
        amount = $2,
        date = $3,
        unit_number = $4,
        description = $5,
        updated_at = NOW()
    WHERE id = $6
    RETURNING id
  `, [
    data.category,
    data.amount,
    data.date,
    data.unit_number,
    data.description || null,
    id
  ]);

  if (!result.rows[0]) return null;
  return get(id);
}

export async function remove(id) {
  await query(`DELETE FROM expenses WHERE id = $1`, [id]);
}

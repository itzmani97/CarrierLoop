import { query } from "../../db/pool.js";

// ═══════════════════════════════════════════════════════════════
// MAINTENANCE RECORDS
// ═══════════════════════════════════════════════════════════════

export async function list() {
  return query(
    `SELECT id, service_date, unit_number, total_amount, description, odometer, vendor_name, currency, payable_id, created_at, updated_at
     FROM maintenance_records
     ORDER BY service_date DESC, id DESC`
  );
}

export async function get(id) {
  return query(`SELECT id, service_date, unit_number, total_amount, description, odometer, vendor_name, currency, payable_id, created_at, updated_at FROM maintenance_records WHERE id = $1`, [id]);
}

export async function create(data) {
  const result = await query(
    `INSERT INTO maintenance_records (
       service_date,
       unit_number,
       total_amount,
       description,
       odometer,
       vendor_name,
       currency,
       updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     RETURNING *`,
    [
      data.service_date,
      data.unit_number,
      data.total_amount,
      data.description,
      data.odometer ?? null,
      data.vendor_name?.trim() || null,
      data.currency || "CAD"
    ]
  );
  const record = (await get(result.rows[0].id)).rows[0];

  // Auto-create Accounts Payable entry if vendor_name is provided
  if (record.vendor_name && Number(record.total_amount) > 0) {
    const payableId = await createLinkedPayable(record);
    if (payableId) {
      await query(`UPDATE maintenance_records SET payable_id = $1, updated_at = NOW() WHERE id = $2`, [payableId, record.id]);
      record.payable_id = payableId;
    }
  }

  return { rows: [record] };
}

export async function update(id, data) {
  const existing = (await get(id)).rows?.[0];

  const result = await query(
    `UPDATE maintenance_records
     SET service_date = $1,
         unit_number = $2,
         total_amount = $3,
         description = $4,
         odometer = $5,
         vendor_name = $6,
         currency = $7,
         updated_at = NOW()
     WHERE id = $8
     RETURNING id`,
    [
      data.service_date,
      data.unit_number,
      data.total_amount,
      data.description,
      data.odometer ?? null,
      data.vendor_name?.trim() || null,
      data.currency || "CAD",
      id
    ]
  );

  if (!result.rows[0]) return null;

  const updated = (await get(id)).rows[0];

  // Sync linked Accounts Payable entry
  await syncLinkedPayable(updated, existing);

  return { rows: [updated] };
}

export async function remove(id) {
  const record = (await get(id)).rows?.[0];

  // Delete linked AP entry if it exists
  if (record?.payable_id) {
    await query(`DELETE FROM accounts_payable WHERE id = $1`, [record.payable_id]);
  }

  await query(`DELETE FROM maintenance_records WHERE id = $1`, [id]);
}

// ═══════════════════════════════════════════════════════════════
// ACCOUNTS PAYABLE AUTO-SYNC
// ═══════════════════════════════════════════════════════════════

/**
 * Calculate due date as 30 days after service_date
 */
function calculateDueDate(serviceDate) {
  if (!serviceDate) return new Date().toISOString().slice(0, 10);
  const d = new Date(serviceDate);
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
}

/**
 * Create a new accounts_payable entry linked to a maintenance record
 */
async function createLinkedPayable(record) {
  const isCAD = (record.currency || "USD") === "CAD";
  const result = await query(
    `INSERT INTO accounts_payable (
       vendor_name, description, category, amount_usd, amount_cad,
       reference_number, invoice_date, due_date, status, unit_number, notes
     )
     VALUES ($1, $2, 'Maintenance', $3, $4, $5, $6, $7, 'Pending', $8, $9)
     RETURNING id`,
    [
      record.vendor_name,
      record.description || `Maintenance - Unit ${record.unit_number}`,
      isCAD ? 0 : Number(record.total_amount),
      isCAD ? Number(record.total_amount) : 0,
      `MAINT-${record.id}`,
      record.service_date,
      calculateDueDate(record.service_date),
      record.unit_number,
      null
    ]
  );
  return result.rows[0]?.id || null;
}

/**
 * Sync an existing accounts_payable entry when the maintenance record is updated
 */
async function syncLinkedPayable(updated, existing) {
  const hasVendor = updated.vendor_name && Number(updated.total_amount) > 0;

  // If vendor removed or amount is zero, delete linked AP
  if (!hasVendor) {
    if (updated.payable_id) {
      await query(`DELETE FROM accounts_payable WHERE id = $1`, [updated.payable_id]);
      await query(`UPDATE maintenance_records SET payable_id = NULL, updated_at = NOW() WHERE id = $1`, [updated.id]);
    }
    return;
  }

  // If vendor changed (different name or no previous link), create new AP and delete old
  if (!updated.payable_id) {
    const payableId = await createLinkedPayable(updated);
    if (payableId) {
      await query(`UPDATE maintenance_records SET payable_id = $1, updated_at = NOW() WHERE id = $2`, [payableId, updated.id]);
    }
    return;
  }

  // Update the existing linked AP entry
  const isCAD = (updated.currency || "USD") === "CAD";
  await query(
    `UPDATE accounts_payable
     SET vendor_name = $1, description = $2, amount_usd = $3, amount_cad = $4,
         reference_number = $5, invoice_date = $6, due_date = $7,
         unit_number = $8, updated_at = NOW()
     WHERE id = $9`,
    [
      updated.vendor_name,
      updated.description || `Maintenance - Unit ${updated.unit_number}`,
      isCAD ? 0 : Number(updated.total_amount),
      isCAD ? Number(updated.total_amount) : 0,
      `MAINT-${updated.id}`,
      updated.service_date,
      calculateDueDate(updated.service_date),
      updated.unit_number,
      updated.payable_id
    ]
  );
}

export async function listReminders() {
  return query(`SELECT id, unit_number, service_type, due_date, due_odometer, notes, is_completed, created_at, updated_at FROM maintenance_reminders WHERE is_completed = false ORDER BY due_date ASC NULLS LAST, id DESC`);
}

export async function createReminder(data) {
  const result = await query(
    `INSERT INTO maintenance_reminders (unit_number, service_type, due_date, due_odometer, notes, is_completed, updated_at) VALUES ($1, $2, $3, $4, $5, FALSE, NOW()) RETURNING *`,
    [data.unit_number, data.service_type, data.due_date || null, data.due_odometer || null, data.notes || null]
  );
  return result.rows[0];
}

export async function completeReminder(id) {
  const result = await query(`UPDATE maintenance_reminders SET is_completed = TRUE, updated_at = NOW() WHERE id = $1 RETURNING *`, [id]);
  return result.rows[0];
}

export async function removeReminder(id) {
  await query(`DELETE FROM maintenance_reminders WHERE id = $1`, [id]);
}

// ═══════════════════════════════════════════════════════════════
// VENDORS
// ═══════════════════════════════════════════════════════════════

export async function listVendors() {
  const result = await query(
    `SELECT id, name, contact_info, phone, email, address, notes, is_active, created_at, updated_at
     FROM vendors ORDER BY name ASC`
  );
  return result.rows;
}

export async function getVendor(id) {
  const result = await query(
    `SELECT id, name, contact_info, phone, email, address, notes, is_active, created_at, updated_at
     FROM vendors WHERE id = $1`, [id]
  );
  return result.rows[0] || null;
}

export async function createVendor(data) {
  const result = await query(
    `INSERT INTO vendors (name, contact_info, phone, email, address, notes)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, contact_info, phone, email, address, notes, is_active, created_at, updated_at`,
    [data.name.trim(), data.contact_info || null, data.phone || null, data.email || null, data.address || null, data.notes || null]
  );
  return result.rows[0];
}

export async function updateVendor(id, data) {
  const result = await query(
    `UPDATE vendors
     SET name = $1, contact_info = $2, phone = $3, email = $4, address = $5, notes = $6, is_active = $7, updated_at = NOW()
     WHERE id = $8
     RETURNING id, name, contact_info, phone, email, address, notes, is_active, created_at, updated_at`,
    [data.name.trim(), data.contact_info || null, data.phone || null, data.email || null, data.address || null, data.notes || null, data.is_active !== false, id]
  );
  return result.rows[0] || null;
}

export async function removeVendor(id) {
  await query(`DELETE FROM vendors WHERE id = $1`, [id]);
}

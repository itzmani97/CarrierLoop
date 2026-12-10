import { query } from "../../db/pool.js";

export async function listAddresses() {
  const res = await query("SELECT id, name, address, city, created_at FROM frequent_addresses ORDER BY name ASC");
  return res.rows;
}

export async function createAddress({ name, address, city }) {
  const res = await query(
    `INSERT INTO frequent_addresses (name, address, city, updated_at)
     VALUES ($1, $2, $3, NOW())
     RETURNING id, name, address, city, created_at`,
    [name, address, city]
  );
  return res.rows[0];
}

export async function deleteAddress(id) {
  const res = await query("DELETE FROM frequent_addresses WHERE id = $1 RETURNING id", [id]);
  return res.rows[0];
}

export async function updateAddress(id, { name, address, city }) {
  const res = await query(
    `UPDATE frequent_addresses
     SET name = $1, address = $2, city = $3, updated_at = NOW()
     WHERE id = $4
     RETURNING id, name, address, city, created_at`,
    [name, address, city, id]
  );
  return res.rows[0];
}


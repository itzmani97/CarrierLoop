import { query } from "../../db/pool.js";
import { clearUserCache } from "../auth/auth.service.js";

export async function updateOrganizationSettings(req, res) {
  const { name, address, city, state, zip, country, phone, email, website, logo_url } = req.body;
  const organizationId = req.organizationId; // injected by requireTenant

  try {
    const result = await query(`
      UPDATE organizations 
      SET 
        name = COALESCE($1, name),
        address = COALESCE($2, address),
        city = COALESCE($3, city),
        state = COALESCE($4, state),
        zip = COALESCE($5, zip),
        country = COALESCE($6, country),
        phone = COALESCE($7, phone),
        email = COALESCE($8, email),
        website = COALESCE($9, website),
        logo_url = COALESCE($10, logo_url)
      WHERE id = $11
      RETURNING *
    `, [name, address, city, state, zip, country, phone, email, website, logo_url, organizationId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Organization not found" });
    }

    clearUserCache();
    res.json(result.rows[0]);
  } catch (err) {
    console.error("Error updating organization settings:", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

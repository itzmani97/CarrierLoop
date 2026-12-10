import { query } from "../../db/pool.js";

/**
 * Get all organizations with high-level statistics (users, loads, etc.)
 */
export async function getOrganizations(req, res) {
  try {
    const result = await query(`
      SELECT 
        o.id, 
        o.name, 
        o.slug, 
        o.status,
        o.created_at,
        (SELECT COUNT(*) FROM users u WHERE u.organization_id = o.id) as user_count,
        (SELECT COUNT(*) FROM loads l WHERE l.organization_id = o.id) as load_count,
        (SELECT COUNT(*) FROM trucks t WHERE t.organization_id = o.id) as truck_count
      FROM organizations o
      ORDER BY o.created_at DESC
    `);
    
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching organizations:", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * Update the status of an organization (e.g. active, suspended)
 */
export async function updateOrganizationStatus(req, res) {
  const { id } = req.params;
  const { status } = req.body;
  
  if (!["pending", "active", "rejected", "suspended"].includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  try {
    // We cannot change the default organization's status to prevent locking out the superadmin
    if (id === "de305d54-75b4-431b-adb2-eb6b9e546013") {
      return res.status(403).json({ message: "Cannot modify root organization status" });
    }

    const result = await query(`
      UPDATE organizations 
      SET status = $1 
      WHERE id = $2 
      RETURNING *
    `, [status, id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Organization not found" });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error("Error updating organization status:", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * Update an organization's limits or subscription info (Placeholder)
 */
export async function updateOrganizationBilling(req, res) {
  const { id } = req.params;
  // Placeholder for future billing/subscription manual overrides
  res.json({ message: "Not implemented yet", organization_id: id });
}

import { query } from "../../db/pool.js";

export async function listBrokers() {
  const res = await query(`
    SELECT cb.id, cb.name, cb.created_at, cb.updated_at,
           cbe.id AS email_id, cbe.type AS email_type, cbe.email
    FROM customs_brokers cb
    LEFT JOIN customs_broker_emails cbe ON cb.id = cbe.broker_id
    ORDER BY cb.name ASC, cbe.type ASC, cbe.email ASC
  `);

  const brokersMap = new Map();
  for (const row of res.rows) {
    if (!brokersMap.has(row.id)) {
      brokersMap.set(row.id, {
        id: row.id,
        name: row.name,
        created_at: row.created_at,
        updated_at: row.updated_at,
        emails: []
      });
    }
    if (row.email_id) {
      brokersMap.get(row.id).emails.push({
        id: row.email_id,
        type: row.email_type,
        email: row.email
      });
    }
  }
  return Array.from(brokersMap.values());
}

export async function createBroker({ name }) {
  const res = await query(
    "INSERT INTO customs_brokers (name, updated_at) VALUES ($1, NOW()) RETURNING id, name, created_at, updated_at",
    [name]
  );
  const broker = res.rows[0];
  broker.emails = [];
  return broker;
}

export async function updateBroker(id, { name }) {
  const res = await query(
    "UPDATE customs_brokers SET name = $1, updated_at = NOW() WHERE id = $2 RETURNING id, name, created_at, updated_at",
    [name, id]
  );
  if (!res.rows[0]) return null;
  
  // Fetch current emails
  const emailsRes = await query(
    "SELECT id, type, email FROM customs_broker_emails WHERE broker_id = $1 ORDER BY type ASC, email ASC",
    [id]
  );
  const broker = res.rows[0];
  broker.emails = emailsRes.rows;
  return broker;
}

export async function deleteBroker(id) {
  const res = await query("DELETE FROM customs_brokers WHERE id = $1 RETURNING id", [id]);
  return res.rows[0];
}

export async function addBrokerEmail({ broker_id, type, email }) {
  const res = await query(
    "INSERT INTO customs_broker_emails (broker_id, type, email, updated_at) VALUES ($1, $2, $3, NOW()) RETURNING id, broker_id, type, email, created_at",
    [broker_id, type, email]
  );
  return res.rows[0];
}

export async function updateBrokerEmail(id, { type, email }) {
  const res = await query(
    "UPDATE customs_broker_emails SET type = $1, email = $2, updated_at = NOW() WHERE id = $3 RETURNING id, broker_id, type, email, created_at",
    [type, email, id]
  );
  return res.rows[0];
}

export async function deleteBrokerEmail(id) {
  const res = await query("DELETE FROM customs_broker_emails WHERE id = $1 RETURNING id", [id]);
  return res.rows[0];
}

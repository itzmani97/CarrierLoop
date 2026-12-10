import { query } from "../../db/pool.js";

export async function list() {
  return query(
    `SELECT 
       t.id, t.title, t.description, t.due_date, t.completed,
       t.category, t.priority, t.status, t.follow_up_date,
       t.contact_name, t.contact_phone, t.contact_email,
       t.load_id, t.assigned_to, t.created_by, t.created_at, t.updated_at,
       u_creator.name AS created_by_name,
       u_assignee.name AS assigned_to_name
     FROM todos t
     LEFT JOIN users u_creator ON t.created_by = u_creator.id
     LEFT JOIN users u_assignee ON t.assigned_to = u_assignee.id
     ORDER BY 
       CASE WHEN t.status = 'completed' OR t.completed THEN 2 ELSE 1 END,
       COALESCE(t.follow_up_date, t.due_date) ASC NULLS LAST,
       t.created_at DESC`
  );
}

export async function create(data) {
  const isCompleted = data.status === "completed" || Boolean(data.completed);
  const status = data.status || (isCompleted ? "completed" : "todo");

  const result = await query(
    `INSERT INTO todos (
       title, description, due_date, completed, category,
       priority, status, follow_up_date, contact_name,
       contact_phone, contact_email, load_id, assigned_to, created_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING *`,
    [
      data.title,
      data.description || null,
      data.due_date || null,
      isCompleted,
      data.category || "general",
      data.priority || "medium",
      status,
      data.follow_up_date || null,
      data.contact_name || null,
      data.contact_phone || null,
      data.contact_email || null,
      data.load_id || null,
      data.assigned_to || null,
      data.created_by || null
    ]
  );
  return result.rows[0];
}

export async function update(id, data) {
  // If completed is explicitly toggled, sync status accordingly
  let status = data.status;
  let completed = data.completed;
  if (completed !== undefined && status === undefined) {
    status = completed ? "completed" : "todo";
  } else if (status !== undefined && completed === undefined) {
    completed = status === "completed";
  }

  const result = await query(
    `UPDATE todos
     SET title = CASE WHEN $1::text IS NOT NULL THEN $2::text ELSE title END,
         description = CASE WHEN $3::text IS NOT NULL THEN $4::text ELSE description END,
         due_date = CASE WHEN $5::text IS NOT NULL THEN $6::date ELSE due_date END,
         completed = CASE WHEN $7::text IS NOT NULL THEN $8::boolean ELSE completed END,
         category = CASE WHEN $9::text IS NOT NULL THEN $10::varchar ELSE category END,
         priority = CASE WHEN $11::text IS NOT NULL THEN $12::varchar ELSE priority END,
         status = CASE WHEN $13::text IS NOT NULL THEN $14::varchar ELSE status END,
         follow_up_date = CASE WHEN $15::text IS NOT NULL THEN $16::date ELSE follow_up_date END,
         contact_name = CASE WHEN $17::text IS NOT NULL THEN $18::varchar ELSE contact_name END,
         contact_phone = CASE WHEN $19::text IS NOT NULL THEN $20::varchar ELSE contact_phone END,
         contact_email = CASE WHEN $21::text IS NOT NULL THEN $22::varchar ELSE contact_email END,
         load_id = CASE WHEN $23::text IS NOT NULL THEN $24::varchar ELSE load_id END,
         assigned_to = CASE WHEN $25::text IS NOT NULL THEN $26::uuid ELSE assigned_to END,
         updated_at = NOW()
     WHERE id = $27
     RETURNING *`,
    [
      data.title !== undefined ? "set" : null,
      data.title ?? null,
      data.description !== undefined ? "set" : null,
      data.description || null,
      data.due_date !== undefined ? "set" : null,
      data.due_date || null,
      completed !== undefined ? "set" : null,
      completed ?? false,
      data.category !== undefined ? "set" : null,
      data.category || "general",
      data.priority !== undefined ? "set" : null,
      data.priority || "medium",
      status !== undefined ? "set" : null,
      status || "todo",
      data.follow_up_date !== undefined ? "set" : null,
      data.follow_up_date || null,
      data.contact_name !== undefined ? "set" : null,
      data.contact_name || null,
      data.contact_phone !== undefined ? "set" : null,
      data.contact_phone || null,
      data.contact_email !== undefined ? "set" : null,
      data.contact_email || null,
      data.load_id !== undefined ? "set" : null,
      data.load_id || null,
      data.assigned_to !== undefined ? "set" : null,
      data.assigned_to || null,
      id
    ]
  );
  return result.rows[0] || null;
}

export async function remove(id) {
  await query(`DELETE FROM todos WHERE id = $1`, [id]);
}

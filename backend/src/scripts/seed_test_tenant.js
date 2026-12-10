import { query } from "../db/pool.js";

async function seed() {
  try {
    await query(`
      INSERT INTO organizations (id, name, slug) 
      VALUES ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Test Carrier B', 'carrier-b') 
      ON CONFLICT (id) DO NOTHING
    `);
    
    await query(`
      INSERT INTO users (id, name, email, password_hash, role, organization_id) 
      VALUES ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3', 'User B', 'userb@carrierb.com', '$2a$10$HoXXLsEuc63Ieijlr5Sk7uwwiWXdZw8dS3sy79bqUP8/F9BE6EyMa', 'admin', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2') 
      ON CONFLICT (email) DO NOTHING
    `);
    
    console.log("Test tenant 'Test Carrier B' and user 'userb@carrierb.com' successfully seeded locally!");
  } catch (err) {
    console.error("Seeding error:", err.message);
  } finally {
    process.exit(0);
  }
}

seed();

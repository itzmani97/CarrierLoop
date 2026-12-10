import pg from "pg";
import fetch from "node-fetch";

import dotenv from "dotenv";
dotenv.config();

const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/carrierloop";

async function testPing() {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  
  try {
    console.log("Fetching a load to test...");
    const loadRes = await pool.query("SELECT id, load_id, tracking_token FROM loads WHERE tracking_token IS NOT NULL LIMIT 1");
    if (loadRes.rows.length === 0) {
      console.error("No loads with tracking tokens found. Make sure migration populated them.");
      return;
    }

    const testLoad = loadRes.rows[0];
    console.log(`Found test load: #${testLoad.load_id} (Token: ${testLoad.tracking_token})`);

    // 1. Send simulated GPS ping from Traccar Client app (uses HTTP GET with query params by default)
    console.log("\nSimulating driver GPS ping...");
    const pingUrl = `http://localhost:4000/api/public/track/ping?id=${testLoad.tracking_token}&lat=43.6532&lon=-79.3832&speed=35.5&batt=90`;
    console.log(`Calling: ${pingUrl}`);
    
    const pingRes = await fetch(pingUrl, { method: "GET" });
    const pingData = await pingRes.json();
    console.log("Ping response:", pingData);

    if (pingData.status !== "success") {
      throw new Error("Ping failed!");
    }

    // 2. Fetch public tracking data
    console.log("\nFetching public tracking data to verify log creation...");
    const trackUrl = `http://localhost:4000/api/public/track/${testLoad.tracking_token}`;
    console.log(`Calling: ${trackUrl}`);

    const trackRes = await fetch(trackUrl);
    const trackData = await trackRes.json();
    console.log("Tracking page payload response (truncated):", {
      load_id: trackData.load_id,
      pickup_city: trackData.pickup_city,
      delivery_city: trackData.delivery_city,
      tracking_token: trackData.tracking_token,
      location_history_length: trackData.location_history?.length,
      latest_history_log: trackData.location_history?.[0]
    });

    if (!trackData.location_history || trackData.location_history.length === 0) {
      throw new Error("Location history is empty!");
    }

    console.log("\n✅ SUCCESS: GPS tracking loop is fully functional!");

  } catch (err) {
    console.error("Error running verification:", err);
  } finally {
    await pool.end();
  }
}

testPing();

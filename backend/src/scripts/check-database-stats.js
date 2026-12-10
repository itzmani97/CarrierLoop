import dotenv from "dotenv";
dotenv.config();

import { summary } from "../modules/dashboard/dashboard.service.js";

async function main() {
  try {
    const data = await summary("tomorrow");
    console.log("Summary call succeeded!");
    console.log("Pickups Tomorrow Count:", data.pickups_today.length);
    console.log("Deliveries Tomorrow Count:", data.deliveries_today.length);
  } catch (err) {
    console.error("Summary call failed:", err);
  }
}

main();

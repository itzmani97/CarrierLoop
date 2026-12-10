import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { bypassTenant } from "../../middleware/tenant.js";
import {
  trackShipment,
  pingLocation,
  calculateMiles,
  geocodeAddress,
  createQuoteRequest,
  createDriverApplication,
  listQuoteRequests,
  updateQuoteStatus,
  listDriverApplications,
  updateApplicationStatus
} from "./public.controller.js";

const router = Router();

// Public endpoints
router.all("/track/ping", bypassTenant, pingLocation);
router.get("/track/:id", bypassTenant, trackShipment);
router.get("/geocode", bypassTenant, geocodeAddress);
router.post("/calculate-miles", bypassTenant, calculateMiles);
router.post("/quote", bypassTenant, createQuoteRequest);
router.post("/apply", bypassTenant, createDriverApplication);

// Staff management endpoints (Authenticated)
router.get("/leads/quotes", authenticate, requirePermission("dashboard.view"), listQuoteRequests);
router.patch("/leads/quotes/:id/status", authenticate, requirePermission("loads.manage"), updateQuoteStatus);
router.get("/leads/applications", authenticate, requirePermission("dashboard.view"), listDriverApplications);
router.patch("/leads/applications/:id/status", authenticate, requirePermission("fleet.manage"), updateApplicationStatus);

export default router;

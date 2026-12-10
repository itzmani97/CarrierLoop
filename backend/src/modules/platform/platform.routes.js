import express from "express";
import { authenticate } from "../../middleware/auth.js";
import { bypassTenant, requirePlatformAdmin } from "../../middleware/tenant.js";
import * as platformController from "./platform.controller.js";

const router = express.Router();

// All platform routes require authentication AND platform admin role
router.use(authenticate);
router.use(requirePlatformAdmin);

// Bypass RLS for these specific routes so the superadmin can see all organizations
router.get("/organizations", bypassTenant, platformController.getOrganizations);
router.put("/organizations/:id/status", bypassTenant, platformController.updateOrganizationStatus);
router.put("/organizations/:id/billing", bypassTenant, platformController.updateOrganizationBilling);

export default router;

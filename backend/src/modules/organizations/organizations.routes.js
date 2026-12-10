import express from "express";
import { authenticate } from "../../middleware/auth.js";
import { requireTenant } from "../../middleware/tenant.js";
import * as organizationsController from "./organizations.controller.js";

const router = express.Router();

router.use(authenticate);
router.use(requireTenant);

// Only admins can update organization settings
router.put("/settings", (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Forbidden: Admin access required" });
  }
  next();
}, organizationsController.updateOrganizationSettings);

export default router;

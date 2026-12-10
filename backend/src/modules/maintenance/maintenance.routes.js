import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { maintenanceController } from "./maintenance.controller.js";
import { maintenanceSchema, reminderSchema, vendorSchema } from "./maintenance.validation.js";
import { getMaintenanceWorkspaceController } from "../workspace/workspace.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("maintenance.view"), maintenanceController.list);
router.get("/workspace", requirePermission("maintenance.view"), getMaintenanceWorkspaceController);
router.get("/reminders", requirePermission("maintenance.view"), maintenanceController.listReminders);
router.post("/reminders", requirePermission("maintenance.manage"), validate(reminderSchema), maintenanceController.createReminder);
router.patch("/reminders/:id/complete", requirePermission("maintenance.manage"), maintenanceController.completeReminder);
router.delete("/reminders/:id", requirePermission("maintenance.delete"), maintenanceController.removeReminder);

// ── Vendors (must be before /:id) ──
router.get("/vendors", requirePermission("maintenance.view"), maintenanceController.listVendors);
router.get("/vendors/:id", requirePermission("maintenance.view"), maintenanceController.getVendor);
router.post("/vendors", requirePermission("maintenance.manage"), validate(vendorSchema), maintenanceController.createVendor);
router.put("/vendors/:id", requirePermission("maintenance.manage"), validate(vendorSchema), maintenanceController.updateVendor);
router.delete("/vendors/:id", requirePermission("maintenance.delete"), maintenanceController.removeVendor);

router.get("/:id", requirePermission("maintenance.view"), maintenanceController.get);
router.post("/", requirePermission("maintenance.manage"), validate(maintenanceSchema), maintenanceController.create);
router.put("/:id", requirePermission("maintenance.manage"), validate(maintenanceSchema), maintenanceController.update);
router.delete("/:id", requirePermission("maintenance.delete"), maintenanceController.remove);

export default router;

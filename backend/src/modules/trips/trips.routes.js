import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import * as ctrl from "./trips.controller.js";
import { getTripWorkspaceController, getTripsListWorkspaceController } from "../workspace/workspace.controller.js";

const router = Router();

router.use(authenticate);

// Trips & Dispatch board
router.get("/", requirePermission("loads.view"), ctrl.getTrips);
router.get("/workspace", requirePermission("loads.view"), getTripsListWorkspaceController);
router.get("/:id/workspace", requirePermission("loads.view"), getTripWorkspaceController);
router.post("/", requirePermission("loads.manage"), ctrl.createTrip);
router.post("/calculate-miles", requirePermission("loads.view"), ctrl.calculateMiles);
router.get("/autocomplete", requirePermission("loads.view"), ctrl.autocompleteAddress);
router.get("/payroll/pending", requirePermission("accounting.view"), ctrl.getPendingPayroll);
router.get("/payroll/approved", requirePermission("accounting.view"), ctrl.getApprovedPayroll);

router.get("/:id", requirePermission("loads.view"), ctrl.getTripById);
router.patch("/:id", requirePermission("loads.manage"), ctrl.updateTrip);

// Stops management
router.post("/:id/stops", requirePermission("loads.manage"), ctrl.addStop);
router.put("/:id/stops/reorder", requirePermission("loads.manage"), ctrl.reorderStops);
router.patch("/stops/:stopId", requirePermission("loads.manage"), ctrl.updateStop);
router.delete("/stops/:stopId", requirePermission("loads.manage"), ctrl.deleteStop);

// Empty miles management
router.post("/:id/empty-miles", requirePermission("loads.manage"), ctrl.addEmptyMiles);
router.delete("/empty-miles/:id", requirePermission("loads.manage"), ctrl.deleteEmptyMiles);

// Accessorials management
router.post("/:id/accessorials", requirePermission("loads.manage"), ctrl.addAccessorial);
router.delete("/accessorials/:id", requirePermission("loads.manage"), ctrl.deleteAccessorial);

// Deductions management
router.post("/:id/deductions", requirePermission("loads.manage"), ctrl.addDeduction);
router.delete("/deductions/:id", requirePermission("loads.manage"), ctrl.deleteDeduction);

// Splitting dispatches
router.post("/:id/split", requirePermission("loads.manage"), ctrl.splitTrip);
router.post("/:id/recalculate-miles", requirePermission("loads.manage"), ctrl.recalculateMilesEndpoint);

// Payroll operations
router.post("/:id/payroll/approve", requirePermission("accounting.view"), ctrl.approvePayroll);
router.patch("/:id/payroll/adjust", requirePermission("loads.manage"), ctrl.updatePayrollAdjustments);

// Trip deletion
router.delete("/:id", requirePermission("loads.manage"), ctrl.deleteTrip);

export default router;

import { Router } from "express";
import * as ctrl from "./statements.controller.js";
import { authenticate, requirePermission } from "../../middleware/auth.js";

const router = Router();

router.use(authenticate);

// Retrieve all driver pay statements
router.get("/", requirePermission("accounting.view"), ctrl.getStatements);

// Owner-operator statements
router.get("/owner-op", requirePermission("accounting.view"), ctrl.getOwnerOpStatements);
router.get("/owner-op/compile-loads", requirePermission("accounting.view"), ctrl.compileOwnerOpLoads);
router.get("/owner-op/:id/pdf", requirePermission("accounting.view"), ctrl.getOwnerOpStatementPdf);
router.post("/owner-op", requirePermission("accounting.view"), ctrl.createOwnerOpStatement);
router.put("/owner-op/:id", requirePermission("accounting.view"), ctrl.updateOwnerOpStatement);
router.patch("/owner-op/:id/status", requirePermission("accounting.view"), ctrl.updateOwnerOpStatus);
router.delete("/owner-op/:id", requirePermission("accounting.view"), ctrl.deleteOwnerOpStatement);

// Compile pending approved trips for a specific driver and date range
router.get("/compile-trips", requirePermission("accounting.view"), ctrl.compileTrips);

// Retrieve statement details by ID
router.get("/:id", requirePermission("accounting.view"), ctrl.getStatementById);

// Download Pay Statement PDF
router.get("/:id/pdf", requirePermission("accounting.view"), ctrl.getStatementPdf);

// Create a new statement record
router.post("/", requirePermission("accounting.view"), ctrl.createStatement);

// Update status of statement (e.g. Paid)
router.patch("/:id/status", requirePermission("accounting.view"), ctrl.updateStatus);

// Delete statement and release linked payroll items
router.delete("/:id", requirePermission("accounting.view"), ctrl.deleteStatement);

export default router;

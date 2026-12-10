import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { previewFuel, importFuel, listFuel, exportFuelUnitPdf, deleteFuel } from "./fuel.controller.js";

const router = Router();

router.use(authenticate);

router.post("/preview", requirePermission("accounting.manage"), previewFuel);
router.post("/import", requirePermission("accounting.manage"), importFuel);
router.get("/export/pdf", requirePermission("accounting.view"), exportFuelUnitPdf);
router.get("/", requirePermission("accounting.view"), listFuel);
router.delete("/:id", requirePermission("accounting.manage"), deleteFuel);

export default router;

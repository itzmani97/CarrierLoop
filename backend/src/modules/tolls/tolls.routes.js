import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { previewTolls, importTolls, listTolls, getUnassignedTags, syncTag, exportTollsUnitPdf } from "./tolls.controller.js";

const router = Router();

router.use(authenticate);

router.post("/preview", requirePermission("accounting.manage"), previewTolls);
router.post("/import", requirePermission("accounting.manage"), importTolls);
router.get("/export/pdf", requirePermission("accounting.view"), exportTollsUnitPdf);
router.get("/", requirePermission("accounting.view"), listTolls);
router.get("/unassigned", requirePermission("accounting.view"), getUnassignedTags);
router.post("/sync", requirePermission("accounting.manage"), syncTag);

export default router;


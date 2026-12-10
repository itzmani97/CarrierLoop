import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import * as controller from "./fuel-rates.controller.js";

const router = Router();

router.use(authenticate);

// Parse and preview feeds
router.post("/preview/avaal", controller.previewAvaal);
router.post("/preview/harnois", controller.previewHarnois);

// Confirm and save rates to database
router.post("/save", controller.saveRates);

// Day-wise comparison & export
router.get("/compare", controller.getComparison);
router.get("/export/pdf", controller.exportPdf);

// Station mappings management
router.get("/stations", controller.listStations);
router.put("/stations/:id", controller.updateStation);

export default router;

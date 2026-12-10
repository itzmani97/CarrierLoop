import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { loadsPdfSchema } from "./reports.validation.js";
import { loadsPdfReport, loadsViewReport, truckProfitabilityReport } from "./reports.controller.js";

const router = Router();

router.use(authenticate);
router.post("/loads/view", requirePermission("reports.view"), validate(loadsPdfSchema), loadsViewReport);
router.post("/loads/pdf", requirePermission("reports.export"), validate(loadsPdfSchema), loadsPdfReport);
router.get("/truck-profitability", requirePermission("reports.view"), truckProfitabilityReport);

export default router;

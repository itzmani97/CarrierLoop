import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { extractionSchema, fileExtractionSchema } from "./extraction.validation.js";
import { extract, extractFromFile } from "./extraction.controller.js";

const router = Router();

router.use(authenticate);
router.post("/parse-email", requirePermission("extraction.use"), validate(extractionSchema), extract);
router.post("/parse-file", requirePermission("extraction.use"), validate(fileExtractionSchema), extractFromFile);

export default router;

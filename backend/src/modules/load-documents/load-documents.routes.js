import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { listDocuments, readDocument, readDocumentFile } from "./load-documents.controller.js";

const router = Router();

router.use(authenticate);
router.get("/", requirePermission("extraction.use"), listDocuments);
router.get("/content", requirePermission("extraction.use"), readDocument);
router.get("/file", requirePermission("extraction.use"), readDocumentFile);

export default router;

import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { invoicesController } from "./invoices.controller.js";
import { invoiceSchema } from "./invoices.validation.js";
import { getInvoicesWorkspaceController } from "../workspace/workspace.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("invoices.view"), invoicesController.list);
router.get("/workspace", requirePermission("invoices.view"), getInvoicesWorkspaceController);
router.get("/meta", requirePermission("invoices.view"), invoicesController.meta);
router.get("/ar-summary", requirePermission("invoices.view"), invoicesController.arSummary);
router.get("/:id/pdf", requirePermission("invoices.view"), invoicesController.generatePdf);
router.get("/:id", requirePermission("invoices.view"), invoicesController.get);
router.post("/", requirePermission("invoices.manage"), validate(invoiceSchema), invoicesController.create);
router.put("/:id", requirePermission("invoices.manage"), validate(invoiceSchema), invoicesController.update);
router.delete("/:id", requirePermission("invoices.delete"), invoicesController.remove);

export default router;

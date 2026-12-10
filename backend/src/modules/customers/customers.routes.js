import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { customersController } from "./customers.controller.js";
import { customerSchema, mergeSchema } from "./customers.validation.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("invoices.view"), customersController.list);
router.get("/lookup", requirePermission("invoices.view"), customersController.lookup);
router.get("/:id", requirePermission("invoices.view"), customersController.get);
router.get("/:id/soa", requirePermission("invoices.view"), customersController.streamSoa);
router.post("/", requirePermission("invoices.manage"), validate(customerSchema), customersController.create);
router.post("/merge", requirePermission("invoices.manage"), validate(mergeSchema), customersController.merge);
router.put("/:id", requirePermission("invoices.manage"), validate(customerSchema), customersController.update);
router.delete("/:id", requirePermission("invoices.delete"), customersController.remove);


export default router;

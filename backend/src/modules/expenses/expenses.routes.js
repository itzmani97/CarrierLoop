import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { expensesController } from "./expenses.controller.js";
import { expenseSchema } from "./expenses.validation.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("maintenance.view"), expensesController.list);
router.get("/:id", requirePermission("maintenance.view"), expensesController.get);
router.post("/", requirePermission("maintenance.manage"), validate(expenseSchema), expensesController.create);
router.put("/:id", requirePermission("maintenance.manage"), validate(expenseSchema), expensesController.update);
router.delete("/:id", requirePermission("maintenance.delete"), expensesController.remove);

export default router;

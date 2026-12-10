import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { communicationSchema, communicationUpdateSchema } from "./communication.validation.js";
import { addLog, listLogs, removeLog, updateLog } from "./communication.controller.js";

const router = Router();

router.use(authenticate);
router.post("/", requirePermission("communications.manage"), validate(communicationSchema), addLog);
router.get("/:loadId", requirePermission("communications.view"), listLogs);
router.put("/:id", requirePermission("communications.manage"), validate(communicationUpdateSchema), updateLog);
router.delete("/:id", requirePermission("communications.manage"), removeLog);

export default router;

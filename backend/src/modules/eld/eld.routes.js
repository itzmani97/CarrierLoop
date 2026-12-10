import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { getStatus, triggerSync } from "./eld.controller.js";

const router = Router();

router.use(authenticate);

router.get("/status", requirePermission("fleet.view"), getStatus);
router.post("/sync", requirePermission("fleet.manage"), triggerSync);

export default router;

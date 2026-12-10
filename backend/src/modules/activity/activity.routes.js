import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { listActivityLogs } from "./activity.controller.js";

const router = Router();

router.use(authenticate);
router.use(requirePermission("activity.view"));

router.get("/", listActivityLogs);

export default router;

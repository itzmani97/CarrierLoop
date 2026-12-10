import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { getSummary, getDailySchedule, getOwnerSummary, getAccountantSummary } from "./dashboard.controller.js";
import { getEgressStats, clearEgressStats } from "../../middleware/egress-tracker.js";
import { getDashboardWorkspaceController } from "../workspace/workspace.controller.js";

const router = Router();

router.use(authenticate);
router.get("/workspace", requirePermission("dashboard.view"), getDashboardWorkspaceController);
router.get("/summary", requirePermission("dashboard.view"), getSummary);
router.get("/daily-schedule", requirePermission("dashboard.view"), getDailySchedule);
router.get("/owner", requirePermission("dashboard.view"), getOwnerSummary);
router.get("/accountant", requirePermission("dashboard.view"), getAccountantSummary);
router.get("/egress-stats", requirePermission("dashboard.view"), (req, res) => res.json(getEgressStats()));
router.post("/egress-stats/clear", requirePermission("users.manage"), (req, res) => {
  clearEgressStats();
  res.json({ message: "Egress stats cleared" });
});

export default router;

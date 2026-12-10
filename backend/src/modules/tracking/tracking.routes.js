import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { checkInSchema } from "./tracking.validation.js";
import { addCheckIn, followUpFlags, listCheckIns } from "./tracking.controller.js";
import * as quickTrackingController from "./quick-tracking.controller.js";

const router = Router();

router.use(authenticate);
router.get("/check-ins", requirePermission("loads.view"), listCheckIns);
router.post("/check-ins", requirePermission("tracking.manage"), validate(checkInSchema), addCheckIn);
router.get("/follow-up", requirePermission("risk.view"), followUpFlags);

// Standalone Quick Tracking Links (Trucker Tools-style)
router.get("/quick-links", requirePermission("fleet.view"), quickTrackingController.listQuickTracks);
router.post("/quick-links", requirePermission("tracking.manage"), quickTrackingController.createQuickTrack);
router.get("/quick-links/:id", requirePermission("fleet.view"), quickTrackingController.getQuickTrack);
router.put("/quick-links/:id", requirePermission("tracking.manage"), quickTrackingController.updateQuickTrack);
router.delete("/quick-links/:id", requirePermission("tracking.manage"), quickTrackingController.deleteQuickTrack);

export default router;

import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import {
  assignSchema,
  autoLoadSchema,
  loadSchema,
  relayHandoffSchema,
  stageSchema,
  trailerSwitchSchema
} from "./loads.validation.js";
import {
  assignLoad,
  autoCreateLoad,
  createLoad,
  driverTrailerSuggestions,
  generatePreviewPdf,
  getLoad,
  listLoads,
  loadHistory,
  relayHandoff,
  removeLoad,
  switchTrailer,
  updateLoad,
  updateStage
} from "./loads.controller.js";
import { getLoadWorkspaceController, getLoadsListWorkspaceController } from "../workspace/workspace.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("loads.view"), listLoads);
router.get("/workspace", requirePermission("loads.view"), getLoadsListWorkspaceController);
router.get("/driver/:driverId/trailer-suggestions", requirePermission("loads.view"), driverTrailerSuggestions);
router.get("/:id/workspace", requirePermission("loads.view"), getLoadWorkspaceController);
router.get("/:id", requirePermission("loads.view"), getLoad);

router.post("/", requirePermission("loads.manage"), validate(loadSchema), createLoad);
router.put("/:id", requirePermission("loads.manage"), validate(loadSchema), updateLoad);
router.post("/auto-create", requirePermission("loads.manage"), validate(autoLoadSchema), autoCreateLoad);
router.patch("/:id/assign", requirePermission("loads.manage"), validate(assignSchema), assignLoad);
router.patch("/:id/relay-handoff", requirePermission("loads.manage"), validate(relayHandoffSchema), relayHandoff);
router.patch("/:id/stage", requirePermission("loads.manage"), validate(stageSchema), updateStage);
router.patch("/:id/switch-trailer", requirePermission("loads.manage"), validate(trailerSwitchSchema), switchTrailer);
router.get("/:id/history", requirePermission("loads.view"), loadHistory);
router.get("/:id/preview-pdf", requirePermission("loads.view"), generatePreviewPdf);
router.delete("/:id", requirePermission("loads.delete"), removeLoad);

export default router;

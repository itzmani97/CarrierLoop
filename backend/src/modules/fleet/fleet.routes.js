import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { truckSchema, trailerSchema, driverSchema } from "./fleet.validation.js";
import { createCrudController, getFleetLocations } from "./fleet.controller.js";
import { getFleetWorkspaceController } from "../workspace/workspace.controller.js";

const router = Router();
const truckController = createCrudController("trucks");
const trailerController = createCrudController("trailers");
const driverController = createCrudController("drivers");

router.use(authenticate);

router.get("/workspace", requirePermission("fleet.view"), getFleetWorkspaceController);
router.get("/locations", requirePermission("fleet.view"), getFleetLocations);
router.get("/trucks", requirePermission("fleet.view"), truckController.list);
router.get("/trucks/:id", requirePermission("fleet.view"), truckController.get);
router.post("/trucks", requirePermission("fleet.manage"), validate(truckSchema), truckController.create);
router.put("/trucks/:id", requirePermission("fleet.manage"), validate(truckSchema), truckController.update);
router.delete("/trucks/:id", requirePermission("fleet.delete"), truckController.remove);

router.get("/trailers", requirePermission("fleet.view"), trailerController.list);
router.get("/trailers/:id", requirePermission("fleet.view"), trailerController.get);
router.post("/trailers", requirePermission("fleet.manage"), validate(trailerSchema), trailerController.create);
router.put("/trailers/:id", requirePermission("fleet.manage"), validate(trailerSchema), trailerController.update);
router.delete("/trailers/:id", requirePermission("fleet.delete"), trailerController.remove);

router.get("/drivers", requirePermission("fleet.view"), driverController.list);
router.get("/drivers/:id", requirePermission("fleet.view"), driverController.get);
router.post("/drivers", requirePermission("fleet.manage"), validate(driverSchema), driverController.create);
router.put("/drivers/:id", requirePermission("fleet.manage"), validate(driverSchema), driverController.update);
router.delete("/drivers/:id", requirePermission("fleet.delete"), driverController.remove);

export default router;

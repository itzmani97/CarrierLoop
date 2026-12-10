import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { letterheadController } from "./letterhead.controller.js";

const router = Router();

router.use(authenticate);

router.post("/generate", letterheadController.generate);
router.get("/blank", letterheadController.downloadBlank);

export default router;

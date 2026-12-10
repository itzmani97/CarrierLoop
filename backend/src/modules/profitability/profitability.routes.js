import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { driverPayConfigSchema, profitabilityInputSchema } from "./profitability.validation.js";
import {
  calculate,
  getLoadProfitability,
  truckMonthlyProfit,
  updateDriverPayConfig
} from "./profitability.controller.js";

const router = Router();

router.use(authenticate);
router.post("/load/:loadId/calculate", requirePermission("profitability.manage"), validate(profitabilityInputSchema), calculate);
router.get("/load/:loadId", requirePermission("profitability.view"), getLoadProfitability);
router.patch("/driver/:driverId/pay-config", requirePermission("profitability.manage"), validate(driverPayConfigSchema), updateDriverPayConfig);
router.get("/truck-monthly", requirePermission("profitability.view"), truckMonthlyProfit);

export default router;

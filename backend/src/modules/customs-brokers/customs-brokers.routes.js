import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import {
  getBrokers,
  createBroker,
  updateBroker,
  deleteBroker,
  addBrokerEmail,
  updateBrokerEmail,
  deleteBrokerEmail
} from "./customs-brokers.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", getBrokers);
router.post("/", createBroker);
router.put("/:id", updateBroker);
router.delete("/:id", deleteBroker);

router.post("/emails", addBrokerEmail);
router.put("/emails/:id", updateBrokerEmail);
router.delete("/emails/:id", deleteBrokerEmail);

export default router;

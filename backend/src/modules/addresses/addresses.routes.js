import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { getAddresses, createAddress, deleteAddress, updateAddress } from "./addresses.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", getAddresses);
router.post("/", createAddress);
router.put("/:id", updateAddress);
router.delete("/:id", deleteAddress);

export default router;


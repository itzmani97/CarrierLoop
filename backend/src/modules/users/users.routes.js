import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { requirePlatformAdmin } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validate.js";
import {
  createUser,
  getMeta,
  listUsers,
  resetPassword,
  updateRolePermissions,
  updateUser,
  getMySignature,
  updateMySignature,
  getRegistrations,
  updateRegistrationStatus
} from "./users.controller.js";
import {
  passwordResetSchema,
  rolePermissionsSchema,
  userCreateSchema,
  userUpdateSchema
} from "./users.validation.js";

const router = Router();

router.use(authenticate);

// Profile signature endpoints (no users.manage permission required)
router.get("/me/signature", getMySignature);
router.put("/me/signature", updateMySignature);

// Platform Administration: Carrier Registrations
router.get("/registrations", requirePlatformAdmin, getRegistrations);
router.patch("/registrations/:id/status", requirePlatformAdmin, updateRegistrationStatus);

router.use(requirePermission("users.manage"));

router.get("/", listUsers);
router.get("/meta", getMeta);
router.post("/", validate(userCreateSchema), createUser);
router.put("/:id", validate(userUpdateSchema), updateUser);
router.put("/:id/password", validate(passwordResetSchema), resetPassword);
router.put("/roles/:roleCode/permissions", validate(rolePermissionsSchema), updateRolePermissions);

export default router;

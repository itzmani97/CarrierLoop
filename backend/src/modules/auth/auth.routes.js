import { Router } from "express";
import { login, me, register } from "./auth.controller.js";
import { validate } from "../../middleware/validate.js";
import { loginSchema, registerSchema } from "./auth.validation.js";
import { authenticate } from "../../middleware/auth.js";
import { authLimiter } from "../../middleware/rate-limiter.js";

const router = Router();

router.post("/login", authLimiter, validate(loginSchema), login);
router.post("/register", authLimiter, validate(registerSchema), register);
router.get("/me", authenticate, me);

export default router;

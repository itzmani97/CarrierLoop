import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { getUserAuthContextById } from "../modules/auth/auth.service.js";
import { tenantStorage } from "../db/pool.js";

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const queryToken = req.query.token;
  if (!authHeader?.startsWith("Bearer ") && !queryToken) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : queryToken;
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await getUserAuthContextById(payload.sub);
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (!user.is_active) {
      return res.status(403).json({ message: "User account is inactive" });
    }
    if (user.organization_status === "suspended") {
      return res.status(403).json({ message: "Organization account is suspended. Please contact support." });
    }
    req.user = { ...user, sub: user.id };
    req.organizationId = user.organization_id;
    
    return tenantStorage.run(user.organization_id, () => {
      return next();
    });
  } catch (error) {
    if (error?.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Session expired" });
    }
    return res.status(401).json({ message: "Invalid token" });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  };
}

export function requirePermission(...permissions) {
  return (req, res, next) => {
    const available = new Set(req.user?.permissions || []);
    if (!req.user || !permissions.every((permission) => available.has(permission))) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  };
}

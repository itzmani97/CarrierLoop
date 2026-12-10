import { tenantStorage } from "../db/pool.js";

export function requireTenant(req, res, next) {
  if (!req.user || !req.user.organization_id) {
    return res.status(401).json({ message: "Tenant context is missing or invalid" });
  }
  req.organizationId = req.user.organization_id;
  return tenantStorage.run(req.organizationId, () => {
    return next();
  });
}

export function bypassTenant(req, res, next) {
  return tenantStorage.run("bypass", () => {
    return next();
  });
}

export function requirePlatformAdmin(req, res, next) {
  console.log("Checking platform admin. User:", req.user?.email, "Org ID:", req.user?.organization_id, "Role:", req.user?.role);
  if (!req.user || req.user.organization_id !== "de305d54-75b4-431b-adb2-eb6b9e546013" || req.user.role !== "admin") {
    console.log("Forbidden!");
    return res.status(403).json({ message: "Forbidden: Platform Administrator access required" });
  }
  return next();
}

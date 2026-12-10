import cors from "cors";
import express from "express";
import helmet from "helmet";
import compression from "compression";
import { env } from "./config/env.js";
import { egressTrackerMiddleware } from "./middleware/egress-tracker.js";
import { invalidateDashboardCache } from "./utils/dashboard-cache.js";
import { invalidateCustomersCache, invalidateVendorsCache } from "./modules/workspace/workspace.service.js";
import { pool } from "./db/pool.js";
import authRoutes from "./modules/auth/auth.routes.js";
import fleetRoutes from "./modules/fleet/fleet.routes.js";
import loadsRoutes from "./modules/loads/loads.routes.js";
import trackingRoutes from "./modules/tracking/tracking.routes.js";
import profitabilityRoutes from "./modules/profitability/profitability.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";
import communicationRoutes from "./modules/communication/communication.routes.js";
import extractionRoutes from "./modules/extraction/extraction.routes.js";
import reportsRoutes from "./modules/reports/reports.routes.js";
import loadDocumentsRoutes from "./modules/load-documents/load-documents.routes.js";
import maintenanceRoutes from "./modules/maintenance/maintenance.routes.js";
import invoicesRoutes from "./modules/invoices/invoices.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import customersRoutes from "./modules/customers/customers.routes.js";
import expensesRoutes from "./modules/expenses/expenses.routes.js";
import accountingRoutes from "./modules/accounting/accounting.routes.js";
import tripsRoutes from "./modules/trips/trips.routes.js";
import addressesRoutes from "./modules/addresses/addresses.routes.js";
import customsBrokersRoutes from "./modules/customs-brokers/customs-brokers.routes.js";
import todosRoutes from "./modules/todos/todos.routes.js";
import statementsRoutes from "./modules/statements/statements.routes.js";
import activityRoutes from "./modules/activity/activity.routes.js";
import publicRoutes from "./modules/public/public.routes.js";
import tollsRoutes from "./modules/tolls/tolls.routes.js";
import fuelRoutes from "./modules/fuel/fuel.routes.js";
import fuelRatesRoutes from "./modules/fuel-rates/fuel-rates.routes.js";
import eldRoutes from "./modules/eld/eld.routes.js";
import letterheadRoutes from "./modules/letterhead/letterhead.routes.js";

import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { apiLimiter, publicLimiter } from "./middleware/rate-limiter.js";

export const app = express();

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
app.use(compression());

// Setup CORS
const origins = (env.clientUrl || "http://localhost:5173")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  return origins.includes(origin) ||
         origins.includes("*") ||
         origin.endsWith(".onrender.com") ||
         origin.endsWith(".dpdns.org") ||
         /^http:\/\/localhost(:\d+)?$/.test(origin) ||
         /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin) ||
         /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/.test(origin) ||
         /^http:\/\/10\.\d+\.\d+\.\d+(:\d+)?$/.test(origin) ||
         /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+(:\d+)?$/.test(origin);
};

app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true
}));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ limit: "2mb", extended: true }));
app.use(egressTrackerMiddleware);

app.use((req, res, next) => {
  const isExcluded = 
    req.path === "/health" ||
    req.path.startsWith("/api/public/track/ping") ||
    req.path.startsWith("/api/public/calculate-miles");

  if (req.method !== "GET" && !isExcluded) {
    invalidateDashboardCache();
    invalidateCustomersCache();
    invalidateVendorsCache();
  }
  next();
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});
app.use("/api/public", publicLimiter, publicRoutes);
app.use("/api", apiLimiter);
app.use("/api/auth", authRoutes);

app.use("/api/fleet", fleetRoutes);
app.use("/api/loads", loadsRoutes);
app.use("/api/tracking", trackingRoutes);
app.use("/api/profitability", profitabilityRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/communications", communicationRoutes);
app.use("/api/extraction", express.json({ limit: "50mb" }), express.urlencoded({ limit: "50mb", extended: true }), extractionRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/load-documents", loadDocumentsRoutes);
app.use("/api/maintenance", maintenanceRoutes);
app.use("/api/invoices", invoicesRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/customers", customersRoutes);
app.use("/api/expenses", expensesRoutes);
app.use("/api/accounting", accountingRoutes);
app.use("/api/trips", tripsRoutes);
app.use("/api/addresses", addressesRoutes);
app.use("/api/customs-brokers", customsBrokersRoutes);
app.use("/api/todos", todosRoutes);
app.use("/api/statements", statementsRoutes);
app.use("/api/activity", activityRoutes);
app.use("/api/tolls", tollsRoutes);
app.use("/api/fuel", express.json({ limit: "50mb" }), express.urlencoded({ limit: "50mb", extended: true }), fuelRoutes);
app.use("/api/fuel-rates", express.json({ limit: "50mb" }), express.urlencoded({ limit: "50mb", extended: true }), fuelRatesRoutes);
app.use("/api/eld", eldRoutes);
app.use("/api/letterhead", letterheadRoutes);
app.use("/api/platform", (await import("./modules/platform/platform.routes.js")).default);
app.use("/api/organizations", (await import("./modules/organizations/organizations.routes.js")).default);

app.use(notFoundHandler);
app.use(errorHandler);

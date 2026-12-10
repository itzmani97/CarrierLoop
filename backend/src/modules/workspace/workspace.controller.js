import * as workspaceService from "./workspace.service.js";

/**
 * Controller for Load Workspace
 */
export async function getLoadWorkspaceController(req, res, next) {
  try {
    const loadId = Number(req.params.id);
    if (!Number.isInteger(loadId) || loadId <= 0) {
      return res.status(400).json({ message: "Invalid Load ID" });
    }

    const allowedSections = ["overview", "trips", "invoice", "communications", "history"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    // Filter requested sections to ensure only supported ones are queried
    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canEdit: req.user.permissions?.includes("loads.manage") || false,
      canViewInvoice: req.user.permissions?.includes("invoices.view") || false,
      canViewCommunications: req.user.permissions?.includes("communications.view") || true, // default allowed if can view load
    };

    const workspaceData = await workspaceService.getLoadWorkspace({
      loadId,
      sections,
      permissions
    });

    if (!workspaceData) {
      return res.status(404).json({ message: "Load not found" });
    }

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Controller for Trip Workspace
 */
export async function getTripWorkspaceController(req, res, next) {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ message: "Invalid Trip ID" });
    }

    const allowedSections = ["trip", "stops", "emptyMiles", "accessorials", "deductions", "payroll", "timeline"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canEdit: req.user.permissions?.includes("loads.manage") || false,
      canViewPayroll: req.user.permissions?.includes("accounting.view") || false,
    };

    const workspaceData = await workspaceService.getTripWorkspace({
      tripId,
      sections,
      permissions
    });

    if (!workspaceData) {
      return res.status(404).json({ message: "Trip not found" });
    }

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Controller for Dashboard Workspace
 */
export async function getDashboardWorkspaceController(req, res, next) {
  try {
    const windowKey = req.query.window || "today";
    const dateValue = req.query.date || null;

    const allowedSections = ["summary", "dailySchedule", "ownerSummary", "accountantSummary", "fleet", "customers"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canViewOwnerSummary: req.user.permissions?.includes("dashboard.view") || false,
      canViewAccountantSummary: req.user.permissions?.includes("dashboard.view") || false,
    };

    const workspaceData = await workspaceService.getDashboardWorkspace({
      sections,
      permissions,
      dateValue,
      windowKey
    });

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Controller for Loads List Workspace
 */
export async function getLoadsListWorkspaceController(req, res, next) {
  try {
    const filters = {
      limit: req.query.limit || null,
      page: Number(req.query.page) || 1,
      search: req.query.search || "",
      sort: req.query.sort || "created_desc",
      stages: req.query.stages ? (Array.isArray(req.query.stages) ? req.query.stages : [req.query.stages]) : []
    };

    const allowedSections = ["loads", "trucks", "trailers", "drivers", "customers", "trips"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canViewFleet: req.user.permissions?.includes("fleet.view") || false,
      canViewInvoices: req.user.permissions?.includes("invoices.view") || false,
    };

    const workspaceData = await workspaceService.getLoadsListWorkspace({
      filters,
      sections,
      permissions
    });

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Controller for Trips List Workspace
 */
export async function getTripsListWorkspaceController(req, res, next) {
  try {
    const filters = {
      limit: req.query.limit || 50,
      page: Number(req.query.page) || 1,
      search: req.query.search || "",
      sort: req.query.sort || "trip_number_desc",
      status: req.query.status || "all",
      driver_id: req.query.driver_id || "all",
      truck_id: req.query.truck_id || "all",
      customer_id: req.query.customer_id || "all",
      broker_name: req.query.broker_name || "all"
    };

    const allowedSections = ["trips", "trucks", "trailers", "drivers", "customers"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canViewFleet: req.user.permissions?.includes("fleet.view") || false,
      canViewInvoices: req.user.permissions?.includes("invoices.view") || false,
    };

    const workspaceData = await workspaceService.getTripsListWorkspace({
      filters,
      sections,
      permissions
    });

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Controller for Invoices List Workspace
 */
export async function getInvoicesWorkspaceController(req, res, next) {
  try {
    const filters = {
      limit: req.query.limit || null,
      page: Number(req.query.page) || 1,
      search: req.query.search || "",
      status: req.query.status || ""
    };

    const allowedSections = ["invoices", "customers", "arSummary"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canViewInvoices: req.user.permissions?.includes("invoices.view") || false,
    };

    const workspaceData = await workspaceService.getInvoicesWorkspace({
      filters,
      sections,
      permissions
    });

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Controller for Fleet Workspace
 */
export async function getFleetWorkspaceController(req, res, next) {
  try {
    const allowedSections = ["trucks", "trailers", "drivers", "activeLoads"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canViewFleet: req.user.permissions?.includes("fleet.view") || false,
    };

    const workspaceData = await workspaceService.getFleetWorkspace({
      sections,
      permissions
    });

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Controller for Maintenance Workspace
 */
export async function getMaintenanceWorkspaceController(req, res, next) {
  try {
    const allowedSections = ["records", "reminders", "expenses", "trucks", "trailers", "vendors"];
    const requestedSections = req.query.sections
      ? req.query.sections.split(",").map((s) => s.trim())
      : allowedSections;

    const sections = requestedSections.filter((s) => allowedSections.includes(s));

    const permissions = {
      canViewMaintenance: req.user.permissions?.includes("maintenance.view") || false,
      canViewFleet: req.user.permissions?.includes("fleet.view") || false,
    };

    const workspaceData = await workspaceService.getMaintenanceWorkspace({
      sections,
      permissions
    });

    return res.json({
      meta: {
        version: 1,
        generatedAt: new Date().toISOString(),
        permissions,
        sectionsRequested: sections
      },
      data: workspaceData
    });
  } catch (error) {
    return next(error);
  }
}

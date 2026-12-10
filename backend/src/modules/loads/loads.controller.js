import * as loadsService from "./loads.service.js";
import { emitDataUpdate, emitEntityUpdate } from "../../socket.js";
import { generateLoadPreviewPdf } from "../invoices/invoices.pdf.js";
import { logActivity, logUserAction } from "../activity/activity.service.js";
import { query } from "../../db/pool.js";

const parseId = (v) => {
  const id = Number(v);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid id");
    error.status = 400;
    throw error;
  }
  return id;
};

const parseLimit = (v) => {
  if (v == null || v === "") return null;
  if (String(v).toLowerCase() === "all") return null;

  const limit = Number(v);
  if (!Number.isInteger(limit) || limit <= 0) {
    const error = new Error("Invalid limit");
    error.status = 400;
    throw error;
  }

  return limit;
};

export async function listLoads(req, res, next) {
  try {
    const limit = req.query.limit || null;
    const page = Number(req.query.page) || 1;
    const search = req.query.search || "";
    const sort = req.query.sort || "created_desc";
    const stages = req.query.stages ? (Array.isArray(req.query.stages) ? req.query.stages : [req.query.stages]) : [];

    const result = await loadsService.listLoads({
      limit,
      page,
      search,
      sort,
      stages
    });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getLoad(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const result = await loadsService.getLoad(id);
    if (!result.rows[0]) return res.status(404).json({ message: "Load not found" });
    return res.json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
}

export async function driverTrailerSuggestions(req, res, next) {
  try {
    const driverId = parseId(req.params.driverId);
    const currentLoadIdRaw = req.query.current_load_id;
    const currentLoadId =
      currentLoadIdRaw === undefined || currentLoadIdRaw === ""
        ? null
        : parseId(currentLoadIdRaw);
    const suggestions = await loadsService.driverTrailerSuggestions(driverId, currentLoadId);
    return res.json(suggestions.rows);
  } catch (error) {
    return next(error);
  }
}

export async function createLoad(req, res, next) {
  try {
    const load = await loadsService.createLoad(req.validatedBody, req.user.sub);
    logActivity(req.user.id, req.user.name, `Created Load: ${load.load_id}`, "load", load.id);
    emitDataUpdate();
    emitEntityUpdate("LOAD", load.id);
    return res.status(201).json(load);
  } catch (error) {
    return next(error);
  }
}

export async function updateLoad(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const load = await loadsService.updateLoad(id, { ...req.validatedBody, version: req.body.version }, req.user.sub);
    if (!load) return res.status(404).json({ message: "Load not found" });
    logActivity(req.user.id, req.user.name, `Updated Load details for: ${load.load_id}`, "load", load.id);
    emitDataUpdate();
    emitEntityUpdate("LOAD", id);
    return res.json(load);
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ message: error.message });
    return next(error);
  }
}

export async function autoCreateLoad(req, res, next) {
  try {
    const load = await loadsService.createLoad(req.validatedBody.load, req.user.sub);
    emitDataUpdate();
    return res.status(201).json(load);
  } catch (error) {
    return next(error);
  }
}

export async function assignLoad(req, res, next) {
  try {
    const id = parseId(req.params.id);

    // Fetch old driver details
    const currentRes = await query("SELECT l.assigned_driver, d.full_name AS driver_name FROM loads l LEFT JOIN drivers d ON d.id = l.assigned_driver WHERE l.id = $1", [id]);
    const oldDriverName = currentRes.rows[0]?.driver_name || "None";

    const load = await loadsService.updateAssignment(id, { ...req.validatedBody, version: req.body.version }, req.user.sub);
    if (!load) return res.status(404).json({ message: "Load not found" });

    // Fetch new driver name
    const newDriverRes = await query("SELECT full_name FROM drivers WHERE id = $1", [req.validatedBody.assigned_driver]);
    const newDriverName = newDriverRes.rows[0]?.full_name || "None";

    await logUserAction(req, `Changed Load Assignment for: ${load.load_id}`, "load", load.id, {
      oldValue: `Driver: ${oldDriverName}`,
      newValue: `Driver: ${newDriverName}`
    });

    emitDataUpdate();
    emitEntityUpdate("LOAD", id);
    return res.json(load);
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ message: error.message });
    return next(error);
  }
}

export async function relayHandoff(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const load = await loadsService.relayHandoff(id, { ...req.validatedBody, version: req.body.version }, req.user.sub);
    if (!load) return res.status(404).json({ message: "Load not found" });
    emitDataUpdate();
    emitEntityUpdate("LOAD", id);
    return res.json(load);
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ message: error.message });
    return next(error);
  }
}

export async function updateStage(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const load = await loadsService.updateStage(id, { ...req.validatedBody, version: req.body.version }, req.user.sub);
    if (!load) return res.status(404).json({ message: "Load not found" });
    logActivity(req.user.id, req.user.name, `Updated stage of Load: ${load.load_id} to '${req.validatedBody.stage}'`, "load", load.id);
    emitDataUpdate();
    emitEntityUpdate("LOAD", id);
    return res.json(load);
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ message: error.message });
    return next(error);
  }
}

export async function switchTrailer(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const { new_trailer_id, reason } = req.validatedBody;
    const load = await loadsService.switchTrailer(id, new_trailer_id, reason, req.user.sub);
    if (!load) return res.status(404).json({ message: "Load not found" });
    emitDataUpdate();
    emitEntityUpdate("LOAD", id);
    return res.json(load);
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ message: error.message });
    return next(error);
  }
}

export async function loadHistory(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const history = await loadsService.loadHistory(id);
    return res.json(history.rows);
  } catch (error) {
    return next(error);
  }
}

export async function removeLoad(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const loadDetails = await loadsService.getLoad(id);
    const loadNo = loadDetails.rows[0]?.load_id || id;
    const removed = await loadsService.removeLoad(id);
    if (!removed) return res.status(404).json({ message: "Load not found" });
    logActivity(req.user.id, req.user.name, `Deleted Load: ${loadNo}`, "load", id);
    emitDataUpdate();
    emitEntityUpdate("LOAD", id);
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

export async function generatePreviewPdf(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const loadResult = await loadsService.getLoad(id);
    const load = loadResult.rows[0];
    if (!load) {
      return res.status(404).json({ message: "Load not found" });
    }
    const loadNumber = load.internal_load_number || "";
    const filename = loadNumber ? `RE${loadNumber}.pdf` : `invoice_load_${id}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    await generateLoadPreviewPdf(id, res);
  } catch (error) {
    if (error.message === "Load not found") {
      return res.status(404).json({ message: "Load not found" });
    }
    return next(error);
  }
}

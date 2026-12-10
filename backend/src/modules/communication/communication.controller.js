import * as communicationService from "./communication.service.js";

export async function addLog(req, res, next) {
  try {
    const item = await communicationService.addLog(req.validatedBody, req.user.sub);
    return res.status(201).json(item);
  } catch (error) {
    return next(error);
  }
}

export async function listLogs(req, res, next) {
  try {
    const loadId = Number(req.params.loadId);
    if (!Number.isInteger(loadId) || loadId <= 0) return res.status(400).json({ message: "Invalid load id" });
    const result = await communicationService.listLogs(loadId);
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
}

export async function updateLog(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid note id" });
    const item = await communicationService.updateLog(id, req.validatedBody.message);
    if (!item) return res.status(404).json({ message: "Note not found" });
    return res.json(item);
  } catch (error) {
    return next(error);
  }
}

export async function removeLog(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid note id" });
    const item = await communicationService.removeLog(id);
    if (!item) return res.status(404).json({ message: "Note not found" });
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

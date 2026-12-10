import * as quickTrackingService from "./quick-tracking.service.js";
import { emitDataUpdate } from "../../socket.js";
import { refreshEldSyncTimerState } from "../eld/eld.service.js";

export async function createQuickTrack(req, res, next) {
  try {
    const { driver_id, pickup_address, delivery_address } = req.body;
    if (!driver_id || !pickup_address || !delivery_address) {
      return res.status(400).json({ message: "driver_id, pickup_address, and delivery_address are required." });
    }

    const organizationId = req.user?.organization_id;
    const userId = req.user?.id;
    const item = await quickTrackingService.createQuickTrack(req.body, userId, organizationId);
    
    emitDataUpdate();
    refreshEldSyncTimerState().catch(() => {});
    return res.status(201).json(item);
  } catch (err) {
    return next(err);
  }
}

export async function listQuickTracks(req, res, next) {
  try {
    const organizationId = req.user?.organization_id;
    const filters = {
      status: req.query.status
    };
    const items = await quickTrackingService.listQuickTracks(organizationId, filters);
    return res.json(items);
  } catch (err) {
    return next(err);
  }
}

export async function getQuickTrack(req, res, next) {
  try {
    const organizationId = req.user?.organization_id;
    const id = parseInt(req.params.id, 10);
    const item = await quickTrackingService.getQuickTrackById(id, organizationId);
    if (!item) {
      return res.status(404).json({ message: "Tracking link not found." });
    }
    return res.json(item);
  } catch (err) {
    return next(err);
  }
}

export async function updateQuickTrack(req, res, next) {
  try {
    const organizationId = req.user?.organization_id;
    const id = parseInt(req.params.id, 10);
    const item = await quickTrackingService.updateQuickTrack(id, req.body, organizationId);
    if (!item) {
      return res.status(404).json({ message: "Tracking link not found." });
    }

    emitDataUpdate();
    refreshEldSyncTimerState().catch(() => {});
    return res.json(item);
  } catch (err) {
    return next(err);
  }
}

export async function deleteQuickTrack(req, res, next) {
  try {
    const organizationId = req.user?.organization_id;
    const id = parseInt(req.params.id, 10);
    const deleted = await quickTrackingService.deleteQuickTrack(id, organizationId);
    if (!deleted) {
      return res.status(404).json({ message: "Tracking link not found." });
    }

    emitDataUpdate();
    refreshEldSyncTimerState().catch(() => {});
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

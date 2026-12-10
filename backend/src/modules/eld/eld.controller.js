import { syncEldTelematics, getEldSyncStatus } from "./eld.service.js";

export async function getStatus(req, res, next) {
  try {
    const status = getEldSyncStatus();
    return res.json(status);
  } catch (err) {
    return next(err);
  }
}

export async function triggerSync(req, res, next) {
  try {
    const result = await syncEldTelematics({ onlyActiveQuickTracks: false });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

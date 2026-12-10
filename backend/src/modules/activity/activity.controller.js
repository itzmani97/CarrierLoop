import * as activityService from "./activity.service.js";

export async function listActivityLogs(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const page = req.query.page ? Number(req.query.page) : 1;
    const search = req.query.search || "";

    const result = await activityService.listActivityLogs({ limit, page, search });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

import { AsyncLocalStorage } from "node:async_hooks";

export const requestStore = new AsyncLocalStorage();
let egressStats = {};

export function egressTrackerMiddleware(req, res, next) {
  const start = Date.now();
  let byteCount = 0;

  // Initialize request context store
  const context = {
    dbBytes: 0,
    dbQueryCount: 0
  };

  // Intercept response write
  const originalWrite = res.write;
  res.write = function (chunk, encoding, callback) {
    if (chunk) {
      byteCount += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk, encoding || "utf8");
    }
    return originalWrite.apply(res, arguments);
  };

  // Intercept response end
  const originalEnd = res.end;
  res.end = function (chunk, encoding, callback) {
    if (chunk) {
      byteCount += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk, encoding || "utf8");
    }

    const duration = Date.now() - start;
    const path = req.baseUrl + req.path;
    const method = req.method;
    const key = `${method} ${path}`;

    if (!egressStats[key]) {
      egressStats[key] = {
        method,
        path,
        requestCount: 0,
        totalBytes: 0,
        maxBytes: 0,
        avgBytes: 0,
        totalDurationMs: 0,
        // Database stats columns
        totalDbBytes: 0,
        maxDbBytes: 0,
        avgDbBytes: 0,
        dbQueryCount: 0
      };
    }

    const stats = egressStats[key];
    stats.requestCount += 1;
    stats.totalBytes += byteCount;
    if (byteCount > stats.maxBytes) {
      stats.maxBytes = byteCount;
    }
    stats.avgBytes = Math.round(stats.totalBytes / stats.requestCount);
    stats.totalDurationMs += duration;

    // Record raw database query stats
    stats.totalDbBytes += context.dbBytes;
    if (context.dbBytes > stats.maxDbBytes) {
      stats.maxDbBytes = context.dbBytes;
    }
    stats.avgDbBytes = Math.round(stats.totalDbBytes / stats.requestCount);
    stats.dbQueryCount += context.dbQueryCount;

    // Log a warning on server console if response exceeds 100 KB
    if (byteCount > 100 * 1024) {
      console.warn(`[EGRESS-SPIKE] ${method} ${req.originalUrl} sent ${(byteCount / 1024).toFixed(2)} KB in ${duration}ms`);
    }

    originalEnd.apply(res, arguments);
  };

  // Run in AsyncLocalStorage request context
  requestStore.run(context, () => {
    next();
  });
}

export function getEgressStats() {
  return Object.values(egressStats).sort((a, b) => b.totalBytes - a.totalBytes);
}

export function clearEgressStats() {
  egressStats = {};
}

import { Server } from "socket.io";
import { env } from "./config/env.js";

let io;

export function initSocket(server) {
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

  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error("Not allowed by CORS"));
        }
      },
      methods: ["GET", "POST"],
      credentials: true
    },
    allowEIO3: true
  });

  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
  });

  return io;
}

export function getIO() {
  if (!io) {
    throw new Error("Socket.io not initialized!");
  }
  return io;
}

export function emitDataUpdate() {
  if (io) {
    io.emit("DATA_UPDATED");
  }
}

/**
 * Emit a lightweight invalidation ping for a specific entity.
 * Frontend uses this to silently refresh only the affected record.
 */
export function emitEntityUpdate(entity, id) {
  if (io && entity && id) {
    io.emit(`${entity.toUpperCase()}_UPDATED`, { id: Number(id) });
  }
}

/**
 * Emit a real-time live GPS tracking ping coordinate update.
 */
export function emitTrackingUpdate(update) {
  if (io) {
    io.emit("tracking:update", update);
  }
}


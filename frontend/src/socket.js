import { io } from "socket.io-client";
import { API_BASE } from "./api";

const getSocketUrl = () => {
  if (!API_BASE.startsWith("http")) {
    return window.location.origin;
  }
  return API_BASE.replace(/\/api$/, "");
};

let socket;

export const initSocket = () => {
  if (!socket) {
    socket = io(getSocketUrl(), {
      transports: ["polling", "websocket"],
      autoConnect: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.on("connect", () => {
      console.log("Connected to WebSocket");
    });

    socket.on("disconnect", () => {
      console.log("Disconnected from WebSocket");
    });
  }
  return socket;
};

export const getSocket = () => {
  if (!socket) {
    return initSocket();
  }
  return socket;
};

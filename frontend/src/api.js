let RAW_API_BASE = import.meta.env.VITE_API_BASE || "/api";
if (RAW_API_BASE.startsWith("http") && !RAW_API_BASE.endsWith("/api")) {
  RAW_API_BASE = RAW_API_BASE.replace(/\/+$/, "") + "/api";
}
export const API_BASE = RAW_API_BASE.replace(/\/+$/, "");

export function buildApiUrl(path) {
  return `${API_BASE}${path}`;
}

function notifyAuthFailure(message) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("tms-auth-failure", { detail: { message } }));
}

export async function apiRequest(path, options = {}, token) {
  let response;
  try {
    response = await fetch(buildApiUrl(path), {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
  } catch (error) {
    throw new Error(`Cannot reach API at ${API_BASE}. Make sure backend is running.`);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) {
      notifyAuthFailure(data.message || "Session expired");
    }
    if (data.errors && Array.isArray(data.errors)) {
      const detail = data.errors.map((e) => `${e.field}: ${e.message}`).join(", ");
      throw new Error(`${data.message || "Validation failed"}: ${detail}`);
    }
    throw new Error(data.message || "Request failed");
  }
  return data;
}

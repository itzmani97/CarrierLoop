import { createContext, useContext, useDeferredValue, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, buildApiUrl } from "../api";
import { getSocket } from "../socket";
import appPackage from "../../package.json";
import StatCard from "../components/StatCard";
import TableCard from "../components/TableCard";
import LoadsByStage from "../components/LoadsByStage";

export const tabs = ["Dashboard", "Loads", "Invoices", "Customers", "Fleet", "Map", "Maintenance", "Tasks", "Accounting", "Reports", "Tools", "Users", "Activity", "Platform"];
export const tabRouteMap = {
  Dashboard: "/dashboard",
  Loads: "/loads",
  Invoices: "/invoices",
  Customers: "/customers",
  Fleet: "/fleet",
  Map: "/map",
  Maintenance: "/maintenance",
  Tasks: "/tasks",
  Accounting: "/accounting",
  
  Reports: "/reports",
  Tools: "/tools",
  Users: "/users",
  Activity: "/activity",
  Platform: "/platform"
};
export const routeToTab = Object.fromEntries(
  Object.entries(tabRouteMap).map(([tab, route]) => [route, tab])
);

const iconStrokeProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

export async function calculateOSRMiles(pickupString, deliveryString, token) {
  if (!pickupString || !deliveryString) return null;
  const data = await apiRequest("/trips/calculate-miles", {
    method: "POST",
    body: JSON.stringify({ pickup: pickupString, delivery: deliveryString })
  }, token);
  return data.miles;
}

export const tabIcons = {
  Dashboard: "dashboard",
  Loads: "loads",
  Invoices: "invoices",
  Customers: "users",
  Fleet: "fleet",
  Map: "map",
  Maintenance: "maintenance",
  Tasks: "tasks",
  Accounting: "invoices",
  
  Reports: "reports",
  Tools: "tools",
  Users: "users",
  Activity: "activity",
  Platform: "admin"
};

export const permissionByTab = {
  Dashboard: "dashboard.view",
  Loads: "loads.view",
  Invoices: "invoices.view",
  Customers: "invoices.view",
  Fleet: "fleet.view",
  Map: "fleet.view",
  Maintenance: "maintenance.view",
  Tasks: "dashboard.view",
  Accounting: "accounting.view",
  
  Reports: "reports.view",
  Tools: "dashboard.view",
  Users: "users.manage",
  Activity: "activity.view"
};

const legacyRolePermissions = {
  admin: Object.values(permissionByTab).concat([
    "loads.manage", "loads.delete", "fleet.manage", "fleet.delete",
    "maintenance.manage", "maintenance.delete", "invoices.manage", "invoices.delete",
    "reports.export", "communications.view", "communications.manage",
    "tracking.manage", "profitability.view", "profitability.manage",
    "loads.view-financials"
  ]),
  dispatcher: [
    "dashboard.view", "loads.view", "loads.manage", "loads.view-financials", "fleet.view", "fleet.manage",
    "maintenance.view", "maintenance.manage", "invoices.view", "invoices.manage",
    "extraction.use", "reports.view", "reports.export", "communications.view",
    "communications.manage", "tracking.manage", "profitability.view", "activity.view"
  ],
  accounting: [
    "dashboard.view", "loads.view", "loads.view-financials", "invoices.view", "invoices.manage",
    "reports.view", "reports.export", "accounting.view", "accounting.manage", "accounting.delete"
  ],
  safety: [
    "dashboard.view", "loads.view", "fleet.view", "maintenance.view", "maintenance.manage",
    "reports.view", "risk.view", "tracking.manage"
  ],
  viewer: [
    "dashboard.view", "loads.view", "fleet.view", "maintenance.view", "invoices.view",
    "reports.view", "risk.view", "chat.view"
  ]
};

export const loadStages = [
  "Booked", "Going to pickup", "at pickup", "Manifest pending",
  "Entry pending", "in yard", "Going to delivery", "At Delivery",
  "Delivered", "invoiced", "Cancelled"
];

export const currencies = ["USD", "CAD"];
export const dashboardWindows = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "7d", label: "7 Days" },
  { value: "custom", label: "Custom Date" },
  { value: "all", label: "All" }
];

const CANADA_REGION_CODES = new Set(["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"]);
const USA_REGION_CODES = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA",
  "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK",
  "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY"
]);
const CANADA_REGION_NAMES = ["ONTARIO", "QUEBEC", "BRITISH COLUMBIA", "ALBERTA", "MANITOBA", "SASKATCHEWAN", "NEW BRUNSWICK", "NOVA SCOTIA", "PRINCE EDWARD ISLAND", "NEWFOUNDLAND", "YUKON", "NORTHWEST TERRITORIES", "NUNAVUT"];
const USA_REGION_NAMES = [
  "ALABAMA", "ALASKA", "ARIZONA", "ARKANSAS", "CALIFORNIA", "COLORADO", "CONNECTICUT", "DELAWARE", "FLORIDA", "GEORGIA",
  "HAWAII", "IDAHO", "ILLINOIS", "INDIANA", "IOWA", "KANSAS", "KENTUCKY", "LOUISIANA", "MAINE", "MARYLAND",
  "MASSACHUSETTS", "MICHIGAN", "MINNESOTA", "MISSISSIPPI", "MISSOURI", "MONTANA", "NEBRASKA", "NEVADA", "NEW HAMPSHIRE",
  "NEW JERSEY", "NEW MEXICO", "NEW YORK", "NORTH CAROLINA", "NORTH DAKOTA", "OHIO", "OKLAHOMA", "OREGON", "PENNSYLVANIA",
  "RHODE ISLAND", "SOUTH CAROLINA", "SOUTH DAKOTA", "TENNESSEE", "TEXAS", "UTAH", "VERMONT", "VIRGINIA", "WASHINGTON",
  "WEST VIRGINIA", "WISCONSIN", "WYOMING", "UNITED STATES"
];

const reportWindows = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "7d", label: "7 Days" },
  { value: "all", label: "All" },
  { value: "custom", label: "Custom" }
];

export const truckTypes = ["cross_border", "local_delivery", "spare"];
export const truckTrailerStatuses = ["available", "assigned", "maintenance", "in_transit", "idle"];
export const driverStatuses = ["available", "assigned", "off_duty", "resigned", "left_company", "terminated"];
export const driverPayTypes = ["per_mile", "percentage", "flat"];
const invoiceLimitOptions = ["10", "20", "50", "all"];
const TIME_STEP_SECONDS = 1800;
export const DASHBOARD_AUTO_REFRESH_SECONDS = 1800;
export const LOAD_SEARCH_RESULT_LIMIT = 250;
const TIME_OPTIONS = Array.from({ length: 48 }, (_, idx) => {
  const hour = String(Math.floor(idx / 2)).padStart(2, "0");
  const minute = idx % 2 === 0 ? "00" : "30";
  return `${hour}:${minute}`;
});
const loadStagePresets = {
  active: loadStages.filter((stage) => !["Delivered", "invoiced", "Cancelled"].includes(stage)),
  billing: ["Delivered", "invoiced"],
  closed: ["invoiced", "Cancelled"]
};
const inactiveTransitStages = new Set(["Booked", "Delivered", "invoiced", "Cancelled"]);

export const ET_OPTS = { timeZone: "America/Toronto" };
const ET_TIME_ZONE = "America/Toronto";
const ET_PARTS_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: ET_TIME_ZONE,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false
});
const ET_OFFSET_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: ET_TIME_ZONE,
  timeZoneName: "shortOffset"
});

export function formatWindow(start, end) {
  if (!start) return "-";
  const startDate = new Date(start);
  if (!end) return startDate.toLocaleString("en-CA", ET_OPTS);
  const endDate = new Date(end);
  const startDay = startDate.toLocaleDateString("en-CA", ET_OPTS);
  const endDay = endDate.toLocaleDateString("en-CA", ET_OPTS);
  if (startDay === endDay) {
    return `${startDay}, ${startDate.toLocaleTimeString("en-CA", { ...ET_OPTS, hour: "numeric", minute: "2-digit" })} - ${endDate.toLocaleTimeString("en-CA", { ...ET_OPTS, hour: "numeric", minute: "2-digit" })}`;
  }
  return `${startDate.toLocaleString("en-CA", ET_OPTS)} - ${endDate.toLocaleString("en-CA", ET_OPTS)}`;
}

export function formatCompactDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-CA", { ...ET_OPTS, month: "numeric", day: "numeric", year: "2-digit", hour: "numeric", minute: "2-digit" });
}

export function formatCompactWindow(start, end) {
  if (!start) return "-";
  const startDate = new Date(start);
  if (Number.isNaN(startDate.getTime())) return end ? `${start} - ${end}` : start;
  if (!end) return formatCompactDateTime(start);
  const endDate = new Date(end);
  if (Number.isNaN(endDate.getTime())) return `${formatCompactDateTime(start)} - ${end}`;
  const sameDay = startDate.toLocaleDateString("en-CA", ET_OPTS) === endDate.toLocaleDateString("en-CA", ET_OPTS);
  if (sameDay) {
    return `${formatCompactDateTime(start)} - ${endDate.toLocaleTimeString("en-CA", { ...ET_OPTS, hour: "numeric", minute: "2-digit" })}`;
  }
  return `${formatCompactDateTime(start)} - ${formatCompactDateTime(end)}`;
}

export function formatCityState(cityStr) {
  if (!cityStr) return "";
  let cleaned = cityStr.trim();
  if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    return `${parts[0].trim()}, ${parts[1].trim()}`;
  }
  const tokens = cleaned.split(/\s+/);
  if (tokens.length > 1) {
    const lastToken = tokens[tokens.length - 1];
    if (lastToken.length === 2 && /^[A-Za-z]{2}$/.test(lastToken)) {
      return `${tokens.slice(0, -1).join(" ")}, ${lastToken.toUpperCase()}`;
    }
  }
  return cleaned;
}

export function formatTime12h(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function formatHeaderDate(dateStr) {
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const dateObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
  }
  return new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
}

export function getUserPermissionSet(user) {
  if (Array.isArray(user?.permissions) && user.permissions.length > 0) {
    return new Set(user.permissions);
  }
  return new Set(legacyRolePermissions[user?.role] || []);
}

export function formatCurrencyAmount(value, currency = "USD") {
  const numeric = Number(value || 0);
  return `${currency} ${numeric.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDuration(seconds) {
  if (seconds == null || Number.isNaN(Number(seconds))) return "-";
  const total = Math.max(0, Math.floor(Number(seconds)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatDeliveryCountdown(seconds) {
  if (seconds == null || Number.isNaN(Number(seconds))) return "-";
  const value = Number(seconds);
  if (value < 0) return `Overdue ${formatDuration(Math.abs(value))}`;
  return `In ${formatDuration(value)}`;
}

export function getDateOnlyTimestamp(value) {
  if (!value) return null;
  const [datePart] = String(value).split("T");
  const parts = datePart.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return null;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day).getTime();
}

export function formatDueInDays(value) {
  const dueTime = getDateOnlyTimestamp(value);
  if (dueTime == null) return "-";
  const now = new Date();
  const todayTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayDiff = Math.ceil((dueTime - todayTime) / 86400000);
  if (dayDiff < 0) return `${Math.abs(dayDiff)} day${Math.abs(dayDiff) === 1 ? "" : "s"} overdue`;
  if (dayDiff === 0) return "Due today";
  return `${dayDiff} day${dayDiff === 1 ? "" : "s"}`;
}

export function toDateTimeLocalInput(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function getETDateTimeParts(date) {
  const values = {};
  for (const part of ET_PARTS_FORMATTER.formatToParts(date)) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  return { year: values.year || "", month: values.month || "", day: values.day || "", hour: values.hour || "", minute: values.minute || "" };
}

export function toETDateTimeLocalInput(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = getETDateTimeParts(date);
  if (!parts.year || !parts.month || !parts.day || !parts.hour || !parts.minute) return "";
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function isoToDateTimeLocalInput(value) {
  return toETDateTimeLocalInput(value);
}

export function formatLocalDateKey(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = getETDateTimeParts(date);
  if (!parts.year) return "";
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function generateLoadId() {
  return `AUTO-${Date.now()}`;
}

export function getStreetAddress(addr) {
  if (!addr) return "";
  const parts = addr.split("|");
  return parts.length > 1 ? parts[1] : parts[0];
}

export function splitDateTimeLocal(value) {
  if (!value) return { date: "", time: "" };
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(String(value))) {
    const [datePart, timePart] = String(value).split("T");
    return { date: datePart || "", time: (timePart || "").slice(0, 5) };
  }
  const asInput = toETDateTimeLocalInput(value);
  if (!asInput) return { date: "", time: "" };
  const [datePart, timePart] = asInput.split("T");
  return { date: datePart || "", time: (timePart || "").slice(0, 5) };
}

function getTimeZoneOffsetMinutes(date, timeZone) {
  const offsetPart = ET_OFFSET_FORMATTER.formatToParts(date).find((part) => part.type === "timeZoneName")?.value || "";
  const match = offsetPart.match(/^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/i);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2] || 0) * 60 + Number(match[3] || 0));
}

export function parseETDatetimeLocal(dtStr) {
  if (!dtStr) return null;
  const [datePart, timePart] = String(dtStr).split("T");
  if (!datePart || !timePart) return null;
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  if (![year, month, day, hour, minute].every(Number.isFinite)) return null;
  let utcMs = Date.UTC(year, month - 1, day, hour, minute);
  let offsetMinutes = getTimeZoneOffsetMinutes(new Date(utcMs), ET_TIME_ZONE);
  utcMs -= offsetMinutes * 60000;
  const adjustedOffsetMinutes = getTimeZoneOffsetMinutes(new Date(utcMs), ET_TIME_ZONE);
  if (adjustedOffsetMinutes !== offsetMinutes) {
    utcMs = Date.UTC(year, month - 1, day, hour, minute) - adjustedOffsetMinutes * 60000;
  }
  const result = new Date(utcMs);
  return Number.isNaN(result.getTime()) ? null : result;
}

export function combineDateTimeLocal(date, time) {
  if (!date || !time) return "";
  return `${date}T${time}`;
}

export function toTwelveHourLabel(time24) {
  const [hRaw, minute] = String(time24 || "00:00").split(":");
  const hour = Number(hRaw);
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${minute} ${suffix}`;
}

export function formatDateTimeDisplay(value) {
  const { date, time } = splitDateTimeLocal(value);
  if (!date || !time) return "Select date & time";
  const [year, month, day] = date.split("-");
  return `${month}/${day}/${year} ${toTwelveHourLabel(time)}`;
}

export function formatDateTimeValue(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-CA", ET_OPTS);
}

export function formatDateOnly(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-CA", ET_OPTS);
}

export function formatInternalLoadNumber(num) {
  if (!num) return "-";
  const str = String(num).trim();
  if (str.toUpperCase().startsWith("RE")) return str;
  return `RE${str}`;
}

export function detectLocationSide(value) {
  const normalized = String(value || "").toUpperCase().replace(/[^A-Z,\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return null;
  const tokens = normalized.split(/[,\s]+/).filter(Boolean);
  if (tokens.length === 0) return null;

  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    if (t === "CANADA" || t === "CAN" || CANADA_REGION_CODES.has(t)) return "canada";
    if (t === "USA" || t === "US" || USA_REGION_CODES.has(t)) return "usa";
  }

  if (CANADA_REGION_NAMES.some((name) => normalized.includes(name))) return "canada";
  if (USA_REGION_NAMES.some((name) => normalized.includes(name))) return "usa";
  return null;
}

export function detectLoadCountry(city, address = null) {
  return detectLocationSide(city) || detectLocationSide(address) || null;
}

const hoursOptions = [
  { value: "00", label: "12 AM" },
  { value: "01", label: "01 AM" },
  { value: "02", label: "02 AM" },
  { value: "03", label: "03 AM" },
  { value: "04", label: "04 AM" },
  { value: "05", label: "05 AM" },
  { value: "06", label: "06 AM" },
  { value: "07", label: "07 AM" },
  { value: "08", label: "08 AM" },
  { value: "09", label: "09 AM" },
  { value: "10", label: "10 AM" },
  { value: "11", label: "11 AM" },
  { value: "12", label: "12 PM" },
  { value: "13", label: "01 PM" },
  { value: "14", label: "02 PM" },
  { value: "15", label: "03 PM" },
  { value: "16", label: "04 PM" },
  { value: "17", label: "05 PM" },
  { value: "18", label: "06 PM" },
  { value: "19", label: "07 PM" },
  { value: "20", label: "08 PM" },
  { value: "21", label: "09 PM" },
  { value: "22", label: "10 PM" },
  { value: "23", label: "11 PM" }
];

const minutesOptions = [
  { value: "00", label: "00" },
  { value: "30", label: "30" }
];

export function DateTime30Field({ value, onChange, required = false }) {
  const displayValue = useMemo(() => {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value))) {
      return value;
    }
    return toETDateTimeLocalInput(value);
  }, [value]);

  const { dateVal, hourVal, minuteVal } = useMemo(() => {
    if (!displayValue) return { dateVal: "", hourVal: "08", minuteVal: "00" };
    const parts = displayValue.split("T");
    const dateVal = parts[0] || "";
    const timePart = parts[1] || "";
    const timeParts = timePart.split(":");
    const rawHour = timeParts[0] || "08";
    const rawMinute = timeParts[1] || "00";

    const m = parseInt(rawMinute, 10) || 0;
    const roundedMin = m >= 45 ? "00" : m >= 15 ? "30" : "00";
    let h = parseInt(rawHour, 10) || 0;
    if (m >= 45) {
      h = (h + 1) % 24;
    }

    return {
      dateVal,
      hourVal: String(h).padStart(2, "0"),
      minuteVal: roundedMin
    };
  }, [displayValue]);

  const handleDateChange = (e) => {
    const nextDate = e.target.value;
    if (!nextDate) {
      onChange("");
    } else {
      onChange(`${nextDate}T${hourVal}:${minuteVal}`);
    }
  };

  const handleHourChange = (e) => {
    const nextHour = e.target.value;
    const todayStr = toETDateTimeLocalInput(new Date()).slice(0, 10);
    onChange(`${dateVal || todayStr}T${nextHour}:${minuteVal}`);
  };

  const handleMinuteChange = (e) => {
    const nextMin = e.target.value;
    const todayStr = toETDateTimeLocalInput(new Date()).slice(0, 10);
    onChange(`${dateVal || todayStr}T${hourVal}:${nextMin}`);
  };

  return (
    <div style={{ display: "flex", gap: "0.35rem", width: "100%" }}>
      <input
        type="date"
        value={dateVal}
        onChange={handleDateChange}
        required={required}
        style={{
          flex: "1 1 auto",
          padding: "0.42rem 0.5rem",
          borderRadius: "var(--radius-md, 6px)",
          border: "1px solid var(--line-strong, #e2e8f0)",
          fontSize: "0.82rem",
          background: "var(--panel, #fff)",
          color: "var(--ink, #000)",
          minHeight: "36px",
          boxSizing: "border-box"
        }}
      />
      <select
        value={hourVal}
        onChange={handleHourChange}
        style={{
          flex: "0 0 85px",
          padding: "0.42rem 0.35rem",
          borderRadius: "var(--radius-md, 6px)",
          border: "1px solid var(--line-strong, #e2e8f0)",
          fontSize: "0.82rem",
          background: "var(--panel, #fff)",
          color: "var(--ink, #000)",
          minHeight: "36px",
          boxSizing: "border-box"
        }}
      >
        {hoursOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      <select
        value={minuteVal}
        onChange={handleMinuteChange}
        style={{
          flex: "0 0 65px",
          padding: "0.42rem 0.35rem",
          borderRadius: "var(--radius-md, 6px)",
          border: "1px solid var(--line-strong, #e2e8f0)",
          fontSize: "0.82rem",
          background: "var(--panel, #fff)",
          color: "var(--ink, #000)",
          minHeight: "36px",
          boxSizing: "border-box"
        }}
      >
        {minutesOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

export function Icon({ name, className = "ui-icon" }) {
  const props = { viewBox: "0 0 24 24", className, "aria-hidden": true };
  switch (name) {
    case "dashboard":
      return <svg {...props}><rect x="3" y="3" width="8" height="8" rx="1.5" {...iconStrokeProps} /><rect x="13" y="3" width="8" height="5" rx="1.5" {...iconStrokeProps} /><rect x="13" y="10" width="8" height="11" rx="1.5" {...iconStrokeProps} /><rect x="3" y="13" width="8" height="8" rx="1.5" {...iconStrokeProps} /></svg>;
    case "activity":
      return <svg {...props}><circle cx="12" cy="12" r="10" {...iconStrokeProps} /><path d="M12 6v6l4 2" {...iconStrokeProps} /></svg>;
    case "loads":
      return <svg {...props}><path d="M6 4h9l3 3v13H6z" {...iconStrokeProps} /><path d="M15 4v4h4" {...iconStrokeProps} /><path d="M9 12h6" {...iconStrokeProps} /><path d="M9 16h6" {...iconStrokeProps} /></svg>;
    case "fleet":
      return <svg {...props}><path d="M3 16V8h11v8" {...iconStrokeProps} /><path d="M14 11h3l4 3v2h-2" {...iconStrokeProps} /><circle cx="7.5" cy="18" r="2" {...iconStrokeProps} /><circle cx="17.5" cy="18" r="2" {...iconStrokeProps} /></svg>;
    case "map":
      return <svg {...props}><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6z" {...iconStrokeProps} /><path d="M9 3v15" {...iconStrokeProps} /><path d="M15 6v15" {...iconStrokeProps} /></svg>;
    case "invoices":
      return <svg {...props}><rect x="4" y="4" width="16" height="16" rx="2" {...iconStrokeProps} /><path d="M8 9h8" {...iconStrokeProps} /><path d="M8 13h8" {...iconStrokeProps} /><path d="M8 17h5" {...iconStrokeProps} /></svg>;
    case "maintenance":
      return <svg {...props}><path d="M14.5 4.5a3.5 3.5 0 0 0 4.7 4.7L13 15.4l-4.4 1.1 1.1-4.4z" {...iconStrokeProps} /><path d="M8.6 12.1 11.9 15.4" {...iconStrokeProps} /></svg>;
    case "extraction":
      return <svg {...props}><path d="M14 3H6v18h12V9z" {...iconStrokeProps} /><path d="M14 3v6h6" {...iconStrokeProps} /><path d="M9 13h6" {...iconStrokeProps} /><path d="M9 17h4" {...iconStrokeProps} /></svg>;
    case "reports":
      return <svg {...props}><path d="M5 20V6l4-3 4 3 4-3 2 1.5V20z" {...iconStrokeProps} /><path d="M8 9h8" {...iconStrokeProps} /><path d="M8 13h8" {...iconStrokeProps} /><path d="M8 17h5" {...iconStrokeProps} /></svg>;
    case "users":
      return <svg {...props}><circle cx="9" cy="8" r="3" {...iconStrokeProps} /><circle cx="17" cy="10" r="2.5" {...iconStrokeProps} /><path d="M4 19c0-2.8 2.4-5 5.5-5S15 16.2 15 19" {...iconStrokeProps} /><path d="M14.5 19c.1-1.8 1.7-3.3 3.8-3.3 1 0 1.9.3 2.7.8" {...iconStrokeProps} /></svg>;
    case "refresh":
      return <svg {...props}><path d="M20 5v5h-5" {...iconStrokeProps} /><path d="M20 10a8 8 0 1 0 2 5.5" {...iconStrokeProps} /></svg>;
    case "create":
      return <svg {...props}><path d="M12 5v14" {...iconStrokeProps} /><path d="M5 12h14" {...iconStrokeProps} /></svg>;
    case "logout":
      return <svg {...props}><path d="M10 17 5 12l5-5" {...iconStrokeProps} /><path d="M5 12h11" {...iconStrokeProps} /><path d="M14 5h5v14h-5" {...iconStrokeProps} /></svg>;
    case "search":
      return <svg {...props}><circle cx="11" cy="11" r="6" {...iconStrokeProps} /><path d="M20 20l-4.2-4.2" {...iconStrokeProps} /></svg>;
    case "copy":
      return <svg {...props}><rect x="9" y="9" width="13" height="13" rx="2" ry="2" {...iconStrokeProps} /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" {...iconStrokeProps} /></svg>;
    case "tasks":
      return <svg {...props}><path d="M9 11l3 3L22 4" {...iconStrokeProps} /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" {...iconStrokeProps} /><path d="M9 7h4" {...iconStrokeProps} /><path d="M9 17h7" {...iconStrokeProps} /></svg>;
    case "tools":
      return <svg {...props}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.77 3.77z" {...iconStrokeProps} /></svg>;
    default:
      return <svg {...props}><circle cx="12" cy="12" r="8" {...iconStrokeProps} /></svg>;
  }
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const navigate = useNavigate();
  const [token, setToken] = useState(localStorage.getItem("tms_token") || "");
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("tms_user") || "null"));
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState("info");
  const toastTimeoutRef = useRef(null);

  const showToast = useCallback((message, type = "info") => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    
    let resolvedType = type;
    if (type === "info" && message) {
      const lower = message.toLowerCase();
      if (
        lower.includes("failed") || 
        lower.includes("error") || 
        lower.includes("invalid") || 
        lower.includes("cannot") || 
        lower.includes("rejected") || 
        lower.includes("conflict") ||
        lower.includes("relay gap:")
      ) {
        resolvedType = "error";
      }
    }

    setToastMessage(message);
    setToastType(resolvedType);
    toastTimeoutRef.current = setTimeout(() => { 
      setToastMessage(""); 
      setToastType("info"); 
      toastTimeoutRef.current = null; 
    }, resolvedType === "error" ? 5500 : 3000);
  }, []);

  useEffect(() => {
    return () => { if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current); };
  }, []);

  const [activeTab, setActiveTab] = useState("Dashboard");
  const [maintenanceSubTab, setMaintenanceSubTab] = useState("reminders");
  const [dashboardWindow, setDashboardWindow] = useState("today");
  const [dashboardDate, setDashboardDate] = useState(() => new Date().toLocaleDateString("en-CA", ET_OPTS));

  const dashboardWindowRef = useRef("today");
  const dashboardDateRef = useRef(new Date().toLocaleDateString("en-CA", ET_OPTS));
  const activeTabRef = useRef("Dashboard");

  useEffect(() => {
    dashboardWindowRef.current = dashboardWindow;
  }, [dashboardWindow]);

  useEffect(() => {
    dashboardDateRef.current = dashboardDate;
  }, [dashboardDate]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  const [dashboardViewMode, setDashboardViewMode] = useState("standard");
  const [scheduleData, setScheduleData] = useState({ loads: [], summary: {} });
  const [scheduleDateMode, setScheduleDateMode] = useState("today");
  const [scheduleCustomDate, setScheduleCustomDate] = useState(() => new Date().toLocaleDateString("en-CA", ET_OPTS));
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [scheduleFilterBroker, setScheduleFilterBroker] = useState("");
  const [scheduleFilterDriver, setScheduleFilterDriver] = useState("");
  const [scheduleFilterStatus, setScheduleFilterStatus] = useState("");
  const [scheduleFilterCountry, setScheduleFilterCountry] = useState("all");
  const [scheduleFilterTimeRange, setScheduleFilterTimeRange] = useState("all");
  const [scheduleGrouping, setScheduleGrouping] = useState("time");
  const [scheduleRefreshCountdown, setScheduleRefreshCountdown] = useState(120);
  const [error, setErrorState] = useState("");
  const setError = useCallback((message) => {
    setErrorState(message);
    if (message && localStorage.getItem("tms_token")) {
      showToast(message, "error");
    }
  }, [showToast]);
  const [dashboard, setDashboard] = useState(null);
  const [loads, setLoads] = useState([]);
  const [loadTableRows, setLoadTableRows] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [fleet, setFleet] = useState({ trucks: [], trailers: [], drivers: [] });
  const [maintenance, setMaintenance] = useState([]);
  const [maintenanceReminders, setMaintenanceReminders] = useState([]);
  const [vendorsList, setVendorsList] = useState([]);
  const [vendorSearch, setVendorSearch] = useState("");
  const [emailText, setEmailText] = useState("");
  const [extracted, setExtracted] = useState(null);
  const [extractionDraft, setExtractionDraft] = useState({
    load_id: "", internal_load_number: "", pickup_datetime: "", pickup_window_end: "",
    delivery_datetime: "", delivery_window_end: "", currency: "USD", stage: "Booked"
  });
  const [isCalculatingMiles, setIsCalculatingMiles] = useState(false);
  const [newLoad, setNewLoad] = useState({
    load_id: "", internal_load_number: "", pu_number: "", broker_name: "", pickup_city: "", pickup_address: "",
    pickup_datetime: "", pickup_window_end: "", delivery_city: "", delivery_address: "",
    delivery_datetime: "", delivery_window_end: "", rate: "", currency: "USD", miles: "", empty_miles: "",
    pars_paps: "", customs_broker: "", assigned_truck: "", assigned_trailer: "", assigned_driver: "",
    stage: "Booked", is_reefer: false, is_hazmat: false, is_team: false,
    is_high_priority: false, is_border_crossing: false, customer_id: "",
    pickup_note: "", delivery_note: "", is_csa: false, is_ctpat: false, is_pip: false, is_tarp: false, is_over_dimension: false,
    is_appointment_pickup: false, is_appointment_delivery: false,
    other_charges: []
  });
  const [loadSearch, setLoadSearch] = useState("");
  const [maintenanceSearch, setMaintenanceSearch] = useState("");
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState("all");
  const [invoiceLimit, setInvoiceLimit] = useState("50");
  const [loadLimit, setLoadLimit] = useState("50");
  const [loadPage, setLoadPage] = useState(1);
  const [loadTotal, setLoadTotal] = useState(0);
  const [loadPages, setLoadPages] = useState(1);
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoiceTotal, setInvoiceTotal] = useState(0);
  const [invoicePages, setInvoicePages] = useState(1);
  const [loadSort, setLoadSort] = useState("delivery_desc");
  const [loadStageFilters, setLoadStageFilters] = useState([]);
  const [editingLoadId, setEditingLoadId] = useState(null);
  const [activeLoadId, setActiveLoadId] = useState(null);
  const [selectedLoad, setSelectedLoad] = useState(null);
  const [drawerDraft, setDrawerDraft] = useState(null);
  const [loadHistory, setLoadHistory] = useState([]);
  const [showAssignmentHistory, setShowAssignmentHistory] = useState(false);
  const [showDriversTable, setShowDriversTable] = useState(true);
  const [showTrucksTable, setShowTrucksTable] = useState(true);
  const [showTrailersTable, setShowTrailersTable] = useState(true);
  const [loadNotes, setLoadNotes] = useState([]);
  const [activeLoadInvoice, setActiveLoadInvoice] = useState(null);
  const [activeLoadTrips, setActiveLoadTrips] = useState([]);
  const [newLoadNote, setNewLoadNote] = useState("");
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingNoteMessage, setEditingNoteMessage] = useState("");
  const [newTruck, setNewTruck] = useState({ unit_number: "", vin: "", plate: "", tag_number: "", truck_type: "cross_border", status: "available" });
  const [newTrailer, setNewTrailer] = useState({ trailer_number: "", vin: "", plate: "", status: "available", trailer_year: "" });
  const [newDriver, setNewDriver] = useState({ full_name: "", phone: "", status: "available", default_truck_id: "", pay_type: "per_mile", pay_value: "0.65" });
  const [newMaintenance, setNewMaintenance] = useState({ service_date: new Date().toISOString().slice(0, 10), unit_number: "", total_amount: "", description: "", odometer: "", vendor_name: "", currency: "CAD" });
  const [editingMaintenanceId, setEditingMaintenanceId] = useState(null);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [newInvoice, setNewInvoice] = useState({ id: null, internal_load_number: "", broker_name: "", amount_usd: "", amount_cad: "", submitted_to_name: "", submission_target: "", status: "Draft", customer_id: "", due_date: "", submitted_at: "", invoice_type: "broker", service_type: "Repair", service_description: "", vehicle_unit: "", vehicle_vin: "", currency: "CAD", tax_rate: "", discount_amount: "", notes: "", items: [] });
  const [customers, setCustomers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [arSummary, setArSummary] = useState(null);
  const [ownerSummaryData, setOwnerSummaryData] = useState(null);
  const [accountantSummaryData, setAccountantSummaryData] = useState(null);
  const [truckProfitabilityData, setTruckProfitabilityData] = useState([]);
  const [dashboardRoleView, setDashboardRoleView] = useState("Standard");
  const [egressStats, setEgressStats] = useState([]);
  const [isFetchingEgress, setIsFetchingEgress] = useState(false);
  const [showArDashboard, setShowArDashboard] = useState(false);
  const [expenseSearch, setExpenseSearch] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [profitabilityMonth, setProfitabilityMonth] = useState("");
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [newCustomer, setNewCustomer] = useState({ id: null, name: "", contact_info: "", address: "", payment_terms: "30", credit_limit: "0", insurance_requirements: "", claims_history: "" });
  const [newExpense, setNewExpense] = useState({ id: null, category: "Fuel", amount: "", date: new Date().toISOString().slice(0, 10), unit_number: "", description: "", vendor_name: "", currency: "CAD" });
  const [reportDraft, setReportDraft] = useState({ window: "today", date_from: "", date_to: "", stage: "", currency: "", broker_name: "", pickup_city: "", delivery_city: "", driver_id: "", truck_id: "", trailer_id: "" });
  const [reportLoading, setReportLoading] = useState(false);
  const [reportPreviewLoading, setReportPreviewLoading] = useState(false);
  const [reportPreview, setReportPreview] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [roleMeta, setRoleMeta] = useState({ roles: [], permission_catalog: [] });
  const [userForm, setUserForm] = useState({ name: "", email: "", password: "", role: "dispatcher", whatsapp_number: "", is_active: true });
  const [editingUserId, setEditingUserId] = useState(null);
  const [rolePermissionDrafts, setRolePermissionDrafts] = useState({});
  const [usersLoading, setUsersLoading] = useState(false);
  const [showLoadFormModal, setShowLoadFormModal] = useState(false);
  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [newReminder, setNewReminder] = useState({ unit_number: "", service_type: "", due_date: "", due_odometer: "", notes: "" });
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [tripsList, setTripsList] = useState([]);
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [editingLegItem, setEditingLegItem] = useState(null);
  const [tripsLoading, setTripsLoading] = useState(false);
  
  // Trip filters and pagination state
  const [tripSearch, setTripSearch] = useState("");
  const [tripLimit, setTripLimit] = useState("50");
  const [tripPage, setTripPage] = useState(1);
  const [tripTotal, setTripTotal] = useState(0);
  const [tripPages, setTripPages] = useState(1);
  const [tripSort, setTripSort] = useState("trip_number_desc");
  const [tripStatusFilter, setTripStatusFilter] = useState("all");
  const [tripDriverFilter, setTripDriverFilter] = useState("all");
  const [tripTruckFilter, setTripTruckFilter] = useState("all");
  const [tripCustomerFilter, setTripCustomerFilter] = useState("all");
  const [tripBrokerFilter, setTripBrokerFilter] = useState("all");

  // Payroll state
  const [pendingPayroll, setPendingPayroll] = useState([]);
  const [approvedPayroll, setApprovedPayroll] = useState([]);
  const [payrollLoading, setPayrollLoading] = useState(false);

  // Pay Statements state
  const [statementsList, setStatementsList] = useState([]);
  const [statementsLoading, setStatementsLoading] = useState(false);

  // Owner-Op Statements state
  const [ownerOpStatementsList, setOwnerOpStatementsList] = useState([]);
  const [ownerOpStatementsLoading, setOwnerOpStatementsLoading] = useState(false);

  const [editingFleetItem, setEditingFleetItem] = useState(null);
  const [fleetEditDraft, setFleetEditDraft] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardRefreshing, setDashboardRefreshing] = useState(false);
  const [dashboardRefreshCountdown, setDashboardRefreshCountdown] = useState(DASHBOARD_AUTO_REFRESH_SECONDS);
  const [newLoadTrailerSuggestions, setNewLoadTrailerSuggestions] = useState([]);
  const [newLoadSuggestionsLoading, setNewLoadSuggestionsLoading] = useState(false);
  const [drawerTrailerSuggestions, setDrawerTrailerSuggestions] = useState([]);
  const [drawerSuggestionsLoading, setDrawerSuggestionsLoading] = useState(false);
  const [driverDefaultTruckDrafts, setDriverDefaultTruckDrafts] = useState({});
  const [trailerYearDrafts, setTrailerYearDrafts] = useState({});
  const [updatingStageLoadId, setUpdatingStageLoadId] = useState(null);
  const [isSavingDetails, setIsSavingDetails] = useState(false);
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);
  const skipNextDataUpdateRef = useRef(false);

  const permissionSet = useMemo(() => getUserPermissionSet(user), [user]);
  const hasPermission = useCallback((permission) => permissionSet.has(permission), [permissionSet]);
  const isAdmin = permissionSet.has("users.manage");
  const isPlatformAdmin = user && user.organization_id === "de305d54-75b4-431b-adb2-eb6b9e546013" && user.role === "admin";
  const canManageLoads = permissionSet.has("loads.manage");
  const canDeleteLoads = permissionSet.has("loads.delete");
  const canManageFleet = permissionSet.has("fleet.manage");
  const canDeleteFleet = permissionSet.has("fleet.delete");
  const canManageMaintenance = permissionSet.has("maintenance.manage");
  const canDeleteMaintenance = permissionSet.has("maintenance.delete");
  const canManageInvoices = permissionSet.has("invoices.manage");
  const canDeleteInvoices = permissionSet.has("invoices.delete");
  const canManageUsers = permissionSet.has("users.manage");

  const availableTabs = useMemo(() => tabs.filter((tab) => hasPermission(permissionByTab[tab])), [hasPermission]);

  const filteredMaintenance = useMemo(() => {
    const query = maintenanceSearch.trim().toLowerCase();
    if (!query) return maintenance;
    return maintenance.filter((item) => ["service_date", "unit_number", "total_amount", "description", "odometer", "vendor_name"].some((field) => String(item[field] ?? "").toLowerCase().includes(query)));
  }, [maintenance, maintenanceSearch]);

  const filteredInvoices = useMemo(() => {
    const query = invoiceSearch.trim().toLowerCase();
    const sorted = [...invoices].sort((a, b) => {
      const aNum = Number(a.internal_load_number);
      const bNum = Number(b.internal_load_number);
      if (Number.isFinite(aNum) && Number.isFinite(bNum)) return bNum - aNum;
      return String(b.internal_load_number || "").localeCompare(String(a.internal_load_number || ""));
    });
    if (!query) return sorted;
    return sorted.filter((item) => ["internal_load_number", "broker_name", "amount_usd", "amount_cad", "submitted_to_name", "submission_target", "source"].some((field) => String(item[field] ?? "").toLowerCase().includes(query)));
  }, [invoiceSearch, invoices]);

  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter((cust) => ["name", "contact_info", "insurance_requirements", "claims_history"].some((field) => String(cust[field] ?? "").toLowerCase().includes(query)));
  }, [customerSearch, customers]);

  const filteredExpenses = useMemo(() => {
    const query = expenseSearch.trim().toLowerCase();
    const sorted = [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date));
    if (!query) return sorted;
    return sorted.filter((exp) => ["category", "amount", "date", "unit_number", "description"].some((field) => String(exp[field] ?? "").toLowerCase().includes(query)));
  }, [expenseSearch, expenses]);

  const deferredLoadSearch = useDeferredValue(loadSearch);
  const deferredInvoiceSearch = useDeferredValue(invoiceSearch);

  const [debouncedLoadSearch, setDebouncedLoadSearch] = useState("");
  const [debouncedInvoiceSearch, setDebouncedInvoiceSearch] = useState("");
  const [debouncedTripSearch, setDebouncedTripSearch] = useState("");

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedLoadSearch(loadSearch);
    }, 600);
    return () => clearTimeout(handler);
  }, [loadSearch]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedInvoiceSearch(invoiceSearch);
    }, 600);
    return () => clearTimeout(handler);
  }, [invoiceSearch]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedTripSearch(tripSearch);
    }, 600);
    return () => clearTimeout(handler);
  }, [tripSearch]);

  const sortedLoads = useMemo(() => {
    const list = loadTableRows;
    const copy = [...list];
    const [field, dir] = (loadSort || "delivery_desc").split("_");
    const dateFields = ["created", "pickup", "delivery"];
    const isDate = dateFields.includes(field);
    copy.sort((a, b) => {
      if (isDate) {
        const aVal = new Date(a[`${field}_at`] || a[`${field}_datetime`] || 0).getTime();
        const bVal = new Date(b[`${field}_at`] || b[`${field}_datetime`] || 0).getTime();
        return dir === "asc" ? aVal - bVal : bVal - aVal;
      }
      if (field === "stage") {
        const order = loadStages;
        const aIdx = order.indexOf(a.stage);
        const bIdx = order.indexOf(b.stage);
        return dir === "asc" ? aIdx - bIdx : bIdx - aIdx;
      }
      return 0;
    });
    return copy;
  }, [loadTableRows, loadSort, loadStages]);

  const visibleLoads = useMemo(() => {
    const q = deferredLoadSearch.trim().toLowerCase();
    if (!q) return sortedLoads.slice(0, LOAD_SEARCH_RESULT_LIMIT);
    return sortedLoads.filter((load) => {
      return [load.load_id, load.internal_load_number, load.broker_name, load.pickup_city, load.delivery_city, load.truck_unit, load.trailer_number, load.driver_name, load.stage, load.currency].some((val) => String(val ?? "").toLowerCase().includes(q));
    }).slice(0, LOAD_SEARCH_RESULT_LIMIT);
  }, [sortedLoads, deferredLoadSearch]);
  const deferredSearchPending = deferredLoadSearch !== loadSearch;

  // Relay draft state
  const [relayDraft, setRelayDraft] = useState({ location: "", new_driver_id: "", new_truck_id: "", note: "" });

  async function login(e) {
    e.preventDefault();
    setError("");
    const formData = new FormData(e.currentTarget);
    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: formData.get("email"), password: formData.get("password") })
      });
      setToken(data.token);
      setUser(data.user);
      localStorage.setItem("tms_token", data.token);
      localStorage.setItem("tms_user", JSON.stringify(data.user));
    } catch (err) {
      setError(err.message);
    }
  }

  async function registerSubmit(companyName, fullName, email, password) {
    setError("");
    try {
      const data = await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({ companyName, fullName, email, password })
      });
      return { success: true, message: data.message };
    } catch (err) {
      setError(err.message);
      return { success: false };
    }
  }

  async function fetchRegistrations() {
    try {
      const data = await apiRequest("/users/registrations", {}, token);
      return data.registrations || [];
    } catch (err) {
      setError(err.message);
      return [];
    }
  }

  async function updateRegistrationStatus(orgId, status) {
    try {
      await apiRequest(`/users/registrations/${orgId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      }, token);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  function logout() {
    setToken("");
    setUser(null);
    setLoads([]);
    setLoadTableRows([]);
    setUsersList([]);
    setRoleMeta({ roles: [], permission_catalog: [] });
    setFleet({ trucks: [], trailers: [], drivers: [] });
    setCustomers([]);
    setTripsList([]);
    localStorage.removeItem("tms_token");
    localStorage.removeItem("tms_user");
  }

  async function fetchCurrentUser() {
    if (!token) return null;
    const result = await apiRequest("/auth/me", {}, token);
    setUser(result.user);
    localStorage.setItem("tms_user", JSON.stringify(result.user));
    return result.user;
  }

  function resetUserForm() {
    setEditingUserId(null);
    setUserForm({ name: "", email: "", password: "", role: roleMeta.roles[0]?.code || "dispatcher", whatsapp_number: "", is_active: true });
  }

  async function loadUserManagementData() {
    if (!token || !canManageUsers) return;
    setUsersLoading(true);
    try {
      const [usersResult, metaResult] = await Promise.all([
        apiRequest("/users", {}, token),
        apiRequest("/users/meta", {}, token)
      ]);
      setUsersList(usersResult);
      setRoleMeta(metaResult);
      setRolePermissionDrafts(Object.fromEntries((metaResult.roles || []).map((role) => [role.code, role.permissions || []])));
      if (!editingUserId) {
        setUserForm((current) => ({ ...current, role: current.role || metaResult.roles?.[0]?.code || "dispatcher" }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setUsersLoading(false);
    }
  }

  // Refresh user permissions from the server on page load so stale localStorage doesn't cause missing permissions
  useEffect(() => {
    if (token) {
      fetchCurrentUser().catch(() => {});
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function handleAuthFailure(event) {
      const message = event?.detail?.message || "Session expired";
      logout();
      setError(`${message}. Please log in again.`);
    }
    window.addEventListener("tms-auth-failure", handleAuthFailure);
    return () => window.removeEventListener("tms-auth-failure", handleAuthFailure);
  }, []);

  // WebSocket invalidation listener — lightweight real-time sync
  useEffect(() => {
    if (!token) return;

    const socket = getSocket();
    let reloadTimeout = null;

    const handleDataUpdated = () => {
      // Skip the reload if the current user just made a change (data already refreshed in save handler)
      if (skipNextDataUpdateRef.current) {
        skipNextDataUpdateRef.current = false;
        return;
      }
      // Only reload real-time operational tabs on global data updates
      const realTimeTabs = ["Dashboard", "Loads", "Trips", "Invoices"];
      const currentTab = activeTabRef.current || activeTab;
      if (!realTimeTabs.includes(currentTab)) {
        return;
      }
      if (reloadTimeout) clearTimeout(reloadTimeout);
      reloadTimeout = setTimeout(() => {
        loadTabSpecificData(activeTabRef.current || activeTab, true).catch(() => {});
      }, 8000); // 8-second debounce to reduce egress from rapid updates
    };

    // Expose skip flag so save handlers can suppress redundant reload
    window.__skipNextDataUpdate = () => { skipNextDataUpdateRef.current = true; };

    const handleLoadUpdated = ({ id }) => {
      if (id && (Number(activeLoadId) === Number(id) || selectedLoad?.id === Number(id))) {
        fetchLoadWorkspace(id).catch(() => {});
      }
    };

    const handleTripUpdated = ({ id }) => {
      if (id && (activeTabRef.current || activeTab) === "Trips") {
        loadTabSpecificData("Trips", true).catch(() => {});
      }
    };

    const handleInvoiceUpdated = ({ id }) => {
      if (id && (activeTabRef.current || activeTab) === "Invoices") {
        loadTabSpecificData("Invoices", true).catch(() => {});
      }
    };

    socket.on("DATA_UPDATED", handleDataUpdated);
    socket.on("LOAD_UPDATED", handleLoadUpdated);
    socket.on("TRIP_UPDATED", handleTripUpdated);
    socket.on("INVOICE_UPDATED", handleInvoiceUpdated);

    return () => {
      if (reloadTimeout) clearTimeout(reloadTimeout);
      socket.off("DATA_UPDATED", handleDataUpdated);
      socket.off("LOAD_UPDATED", handleLoadUpdated);
      socket.off("TRIP_UPDATED", handleTripUpdated);
      socket.off("INVOICE_UPDATED", handleInvoiceUpdated);
      delete window.__skipNextDataUpdate;
    };
  }, [token, activeTab, activeLoadId, selectedLoad?.id]);

  const fetchDashboardData = useCallback(async ({ silent = false } = {}) => {
    if (!token) return null;
    const curWindow = dashboardWindowRef.current || dashboardWindow || "today";
    const curDate = dashboardDateRef.current || dashboardDate || "";
    const dateVal = curWindow === "custom" ? curDate : "";
    const queryParams = new URLSearchParams({
      window: curWindow,
      sections: "summary",
      ...(dateVal ? { date: dateVal } : {})
    });
    if (!silent) setDashboardRefreshing(true);
    try {
      const workspace = await apiRequest(`/dashboard/workspace?${queryParams.toString()}`, {}, token);
      const summary = workspace.data?.summary || null;
      setDashboard(summary);
      return summary;
    } finally {
      if (!silent) setDashboardRefreshing(false);
    }
  }, [token, dashboardWindow, dashboardDate]);

  async function handleDashboardWindowChange(newWindow) {
    dashboardWindowRef.current = newWindow;
    setDashboardWindow(newWindow);
  }

  async function handleDashboardDateChange(newDate) {
    if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    dashboardDateRef.current = newDate;
    setDashboardDate(newDate);
  }

  async function refreshLoadTableData() {
    await loadTabSpecificData("Loads", true);
    return loadTableRows;
  }

  const getScheduleTargetDate = useCallback(() => {
    if (scheduleDateMode === "today") return new Date().toLocaleDateString("en-CA", ET_OPTS);
    if (scheduleDateMode === "tomorrow") {
      const tomorrowDate = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" }));
      tomorrowDate.setDate(tomorrowDate.getDate() + 1);
      return tomorrowDate.toLocaleDateString("en-CA", ET_OPTS);
    }
    return scheduleCustomDate || new Date().toLocaleDateString("en-CA", ET_OPTS);
  }, [scheduleDateMode, scheduleCustomDate]);

  const fetchSchedule = useCallback(async (targetDate) => {
    if (!token) return;
    setScheduleLoading(true);
    try {
      const data = await apiRequest(`/dashboard/daily-schedule?date=${targetDate}`, {}, token);
      setScheduleData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setScheduleLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (activeTab !== "Dashboard" || dashboardViewMode !== "schedule") return;
    const targetDate = getScheduleTargetDate();
    fetchSchedule(targetDate);
    setScheduleRefreshCountdown(120);
    const intervalId = setInterval(() => {
      fetchSchedule(getScheduleTargetDate());
      setScheduleRefreshCountdown(120);
    }, 120000);
    const tickerId = setInterval(() => {
      setScheduleRefreshCountdown((prev) => prev <= 1 ? 120 : prev - 1);
    }, 1000);
    return () => { clearInterval(intervalId); clearInterval(tickerId); };
  }, [activeTab, dashboardViewMode, scheduleDateMode, scheduleCustomDate, fetchSchedule, getScheduleTargetDate]);

  const filteredScheduleLists = useMemo(() => {
    const targetDate = getScheduleTargetDate();
    const filtered = (scheduleData.loads || []).filter((load) => {
      if (scheduleSearch) {
        const q = scheduleSearch.toLowerCase();
        const match = [load.load_id, load.internal_load_number, load.broker_name, load.driver_name, load.truck_number, load.trailer_number, load.pickup_city, load.delivery_city, load.stage].some((v) => String(v || "").toLowerCase().includes(q));
        if (!match) return false;
      }
      if (scheduleFilterBroker && load.broker_name !== scheduleFilterBroker) return false;
      if (scheduleFilterDriver && load.driver_name !== scheduleFilterDriver) return false;
      if (scheduleFilterStatus && load.stage !== scheduleFilterStatus) return false;
      return true;
    });

    const canadaPickups = [], canadaDeliveries = [], usaPickups = [], usaDeliveries = [];
    const getTimeGroup = (isoString) => {
      if (!isoString) return "No Appointment Time";
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "No Appointment Time";
      const hourEt = parseInt(d.toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour12: false, hour: "2-digit" }), 10);
      if (hourEt >= 6 && hourEt < 12) return "Morning (06:00 AM - 11:59 AM)";
      if (hourEt >= 12 && hourEt < 18) return "Afternoon (12:00 PM - 05:59 PM)";
      return "Evening / Night (06:00 PM - 05:59 AM)";
    };

    filtered.forEach((load) => {
      const isPickupToday = new Date(load.pickup_datetime).toLocaleDateString("en-CA", ET_OPTS) === targetDate;
      const isDeliveryToday = new Date(load.delivery_datetime).toLocaleDateString("en-CA", ET_OPTS) === targetDate;
      if (isPickupToday) {
        const group = getTimeGroup(load.pickup_datetime);
        let matchesTime = true;
        if (scheduleFilterTimeRange === "morning") matchesTime = group.startsWith("Morning");
        else if (scheduleFilterTimeRange === "afternoon") matchesTime = group.startsWith("Afternoon");
        else if (scheduleFilterTimeRange === "evening") matchesTime = group.startsWith("Evening");
        if (matchesTime) {
          const side = detectLocationSide(load.pickup_city);
          if (side === "usa") { if (scheduleFilterCountry === "all" || scheduleFilterCountry === "usa") usaPickups.push(load); }
          else { if (scheduleFilterCountry === "all" || scheduleFilterCountry === "canada") canadaPickups.push(load); }
        }
      }
      if (isDeliveryToday) {
        const group = getTimeGroup(load.delivery_datetime);
        let matchesTime = true;
        if (scheduleFilterTimeRange === "morning") matchesTime = group.startsWith("Morning");
        else if (scheduleFilterTimeRange === "afternoon") matchesTime = group.startsWith("Afternoon");
        else if (scheduleFilterTimeRange === "evening") matchesTime = group.startsWith("Evening");
        if (matchesTime) {
          const side = detectLocationSide(load.delivery_city);
          if (side === "usa") { if (scheduleFilterCountry === "all" || scheduleFilterCountry === "usa") usaDeliveries.push(load); }
          else { if (scheduleFilterCountry === "all" || scheduleFilterCountry === "canada") canadaDeliveries.push(load); }
        }
      }
    });

    return { canadaPickups, canadaDeliveries, usaPickups, usaDeliveries };
  }, [scheduleData, scheduleSearch, scheduleFilterBroker, scheduleFilterDriver, scheduleFilterStatus, scheduleFilterCountry, scheduleFilterTimeRange, getScheduleTargetDate]);

  const formatScheduleTime = (isoString) => {
    if (!isoString) return "No Appointment Time";
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "No Appointment Time";
    return d.toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit" });
  };

  const getLoadStatusColor = (load, isPickup) => {
    if (["Delivered", "invoiced"].includes(load.stage)) return "status-grey";
    const apptTime = new Date(isPickup ? load.pickup_datetime : load.delivery_datetime).getTime();
    const now = Date.now();
    if (isPickup) { if (["Booked", "Going to pickup"].includes(load.stage) && now > apptTime) return "status-red"; }
    else { if (!["Delivered", "invoiced", "Cancelled"].includes(load.stage) && now > apptTime) return "status-red"; }
    const twoHoursMs = 2 * 60 * 60 * 1000;
    if (apptTime - now > 0 && apptTime - now <= twoHoursMs) return "status-yellow";
    return "status-green";
  };

  const processGroupAndSort = (loadsList, type, isPickup) => {
    const groups = {};
    const getTimeGroup = (isoString) => {
      if (!isoString) return "No Appointment Time";
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "No Appointment Time";
      const hourEt = parseInt(d.toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour12: false, hour: "2-digit" }), 10);
      if (hourEt >= 6 && hourEt < 12) return "Morning (06:00 AM - 11:59 AM)";
      if (hourEt >= 12 && hourEt < 18) return "Afternoon (12:00 PM - 05:59 PM)";
      return "Evening / Night (06:00 PM - 05:59 AM)";
    };
    loadsList.forEach((load) => {
      let key = "";
      if (type === "time") key = getTimeGroup(isPickup ? load.pickup_datetime : load.delivery_datetime);
      else if (type === "driver") key = load.driver_name || "👤 Unassigned Drivers";
      else key = load.broker_name || "🏢 Unknown Brokers";
      if (!groups[key]) groups[key] = [];
      groups[key].push(load);
    });
    const sortField = isPickup ? "pickup_datetime" : "delivery_datetime";
    Object.keys(groups).forEach((key) => {
      groups[key].sort((a, b) => {
        const tA = a[sortField] ? new Date(a[sortField]).getTime() : Infinity;
        const tB = b[sortField] ? new Date(b[sortField]).getTime() : Infinity;
        return tA - tB;
      });
    });
    const sortedKeys = Object.keys(groups).sort((a, b) => {
      if (type === "time") {
        const order = { "Morning (06:00 AM - 11:59 AM)": 1, "Afternoon (12:00 PM - 05:59 PM)": 2, "Evening / Night (06:00 PM - 05:59 AM)": 3, "No Appointment Time": 4 };
        return (order[a] || 5) - (order[b] || 5);
      }
      return a.localeCompare(b);
    });
    return { sortedKeys, groups };
  };

  const exportScheduleToExcel = () => {
    const headers = ["Country", "Type", "Time", "City", "Broker", "Driver", "Truck", "Load Number", "Indicators", "Status"];
    const rows = [];
    const getFlags = (load) => {
      const list = [];
      if (load.is_reefer) list.push("Reefer");
      if (load.is_hazmat) list.push("Hazmat");
      if (load.is_team) list.push("Team");
      if (load.is_high_priority) list.push("High Priority");
      if (load.is_border_crossing) list.push("Border Crossing");
      return list.join(" | ");
    };
    const formatRow = (country, type, list, isPickup) => {
      list.forEach((load) => {
        rows.push([country, type, formatScheduleTime(isPickup ? load.pickup_datetime : load.delivery_datetime), isPickup ? load.pickup_city : load.delivery_city, load.broker_name || "", load.driver_name || "", load.truck_number || "", load.load_id || "", getFlags(load), load.stage || ""]);
      });
    };
    const { canadaPickups, canadaDeliveries, usaPickups, usaDeliveries } = filteredScheduleLists;
    formatRow("Canada", "Pickup", canadaPickups, true);
    formatRow("Canada", "Delivery", canadaDeliveries, false);
    formatRow("USA", "Pickup", usaPickups, true);
    formatRow("USA", "Delivery", usaDeliveries, false);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `daily_schedule_${getScheduleTargetDate()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderScheduleSection = (title, pickups, deliveries) => {
    if (pickups.length === 0 && deliveries.length === 0) return null;
    const renderLoadList = (list, isPickup) => {
      const processed = processGroupAndSort(list, scheduleGrouping, isPickup);
      return processed.sortedKeys.map((groupKey) => (
        <div key={groupKey} className="schedule-group-container">
          <div className="group-title-banner">{groupKey}</div>
          <div className="schedule-cards-list">
            {processed.groups[groupKey].map((load) => (
              <div key={load.id} className={`schedule-row-card ${getLoadStatusColor(load, isPickup)}`}>
                <div className="time-col">{formatScheduleTime(isPickup ? load.pickup_datetime : load.delivery_datetime)}</div>
                <div className="city-col">{isPickup ? load.pickup_city : load.delivery_city}</div>
                <div className="broker-col">{load.broker_name || "—"}</div>
                <div className="driver-col">👤 {load.driver_name || "Unassigned"}</div>
                <div className="truck-col">{load.truck_number ? `🚛 ${load.truck_number}` : "—"}</div>
                <div className="load-num-col" onClick={() => navigate(`/loads/${load.id}`)}>{load.load_id || load.internal_load_number}</div>
                <div className="indicators-col">
                  <div className="schedule-indicators">
                    {load.is_reefer && <span className="schedule-indicator-icon" title="Reefer">❄️</span>}
                    {load.is_hazmat && <span className="schedule-indicator-icon" title="Hazmat">☣️</span>}
                    {load.is_team && <span className="schedule-indicator-icon" title="Team">👥</span>}
                    {load.is_high_priority && <span className="schedule-indicator-icon" title="High Priority">🚨</span>}
                    {load.is_border_crossing && <span className="schedule-indicator-icon" title="Cross-Border">🛃</span>}
                  </div>
                </div>
                <div className="status-col"><span className={`badge-${getLoadStatusColor(load, isPickup).split("-")[1]}`}>{load.stage}</span></div>
              </div>
            ))}
          </div>
        </div>
      ));
    };
    return (
      <div className="country-operations-section">
        <h2 className="country-section-header">{title}</h2>
        {pickups.length > 0 && (<><h4 className="subdivision-header">📥 Pickups ({pickups.length})</h4>{renderLoadList(pickups, true)}</>)}
        {deliveries.length > 0 && (<><h4 className="subdivision-header">📤 Deliveries ({deliveries.length})</h4>{renderLoadList(deliveries, false)}</>)}
      </div>
    );
  };

  async function loadTabSpecificData(tab = activeTab, forceRefresh = false, skipActiveLoadRefresh = false) {
    if (!token) return;
    setRefreshing(true);
    try {
      if (!dashboard && tab !== "Dashboard" && hasPermission("dashboard.view")) {
        fetchDashboardData({ silent: true }).catch(() => {});
      }
      if (tab === "Dashboard") {
        const sections = ["summary"];
        if (forceRefresh || !(fleet.trucks?.length > 0) || !(fleet.trailers?.length > 0) || !(fleet.drivers?.length > 0)) sections.push("fleet");
        if (!(customers?.length > 0)) sections.push("customers"); // Only fetch if not already loaded (dashboard doesn't use customers)

        const curWindow = dashboardWindowRef.current || dashboardWindow || "today";
        const curDate = dashboardDateRef.current || dashboardDate || "";
        const dateVal = curWindow === "custom" ? curDate : "";
        const queryParams = new URLSearchParams({
          window: curWindow,
          sections: sections.join(","),
          ...(dateVal ? { date: dateVal } : {})
        });

        const workspace = await apiRequest(`/dashboard/workspace?${queryParams.toString()}`, {}, token);
        const { data } = workspace;

        if (data.summary) setDashboard(data.summary);
        if (data.ownerSummary !== undefined) setOwnerSummaryData(data.ownerSummary);
        if (data.accountantSummary !== undefined) setAccountantSummaryData(data.accountantSummary);
        if (data.fleet) setFleet(data.fleet);
        if (data.customers) setCustomers(data.customers);
      } else if (tab === "Loads") {
        const stagesParam = loadStageFilters.length > 0 ? `&` + loadStageFilters.map(s => `stages=${encodeURIComponent(s)}`).join("&") : "";
        const limitStr = loadLimit === "all" ? "all" : loadLimit;
        
        // Optimize sections to avoid re-fetching static datasets (fleet, customers) if already in memory
        const sections = ["loads"];
        if (forceRefresh || !(tripsList?.length > 0)) {
          sections.push("trips");
        }
        if (!(fleet.trucks?.length > 0) || !(fleet.trailers?.length > 0) || !(fleet.drivers?.length > 0)) {
          sections.push("trucks", "trailers", "drivers");
        }
        if (!(customers?.length > 0)) {
          sections.push("customers");
        }
        
        const queryParams = `limit=${limitStr}&page=${loadPage}&search=${encodeURIComponent(debouncedLoadSearch)}&sort=${loadSort}${stagesParam}&sections=${sections.join(",")}`;
        
        const workspace = await apiRequest(`/loads/workspace?${queryParams}`, {}, token);
        const { data } = workspace;

        if (data.loads) {
          const loadsData = data.loads;
          if (loadsData && loadsData.rows) {
            setLoads(loadsData.rows);
            setLoadTableRows(loadsData.rows);
            setLoadTotal(loadsData.total || 0);
            setLoadPages(loadsData.pages || 1);
          } else {
            const list = Array.isArray(loadsData) ? loadsData : [];
            setLoads(list);
            setLoadTableRows(list);
            setLoadTotal(list.length);
            setLoadPages(1);
          }
        }
        if (data.trucks || data.trailers || data.drivers) {
          setFleet({
            trucks: data.trucks || [],
            trailers: data.trailers || [],
            drivers: data.drivers || []
          });
        }
        if (data.customers) {
          setCustomers(data.customers);
        }
        if (data.trips) {
          setTripsList(data.trips);
        }
      } else if (tab === "Trips") {
        // Optimize sections to avoid re-fetching static datasets (fleet, customers) if already in memory
        const sections = ["trips"];
        if (!(fleet.trucks?.length > 0) || !(fleet.trailers?.length > 0) || !(fleet.drivers?.length > 0)) {
          sections.push("trucks", "trailers", "drivers");
        }
        if (!(customers?.length > 0)) {
          sections.push("customers");
        }

        const queryParams = new URLSearchParams({
          limit: tripLimit,
          page: tripPage.toString(),
          search: debouncedTripSearch,
          sort: tripSort,
          status: tripStatusFilter,
          driver_id: tripDriverFilter,
          truck_id: tripTruckFilter,
          customer_id: tripCustomerFilter,
          broker_name: tripBrokerFilter,
          sections: sections.join(",")
        });
        
        const workspace = await apiRequest(`/trips/workspace?${queryParams.toString()}`, {}, token);
        const { data } = workspace;

        if (data.trips) {
          const tripsData = data.trips;
          if (tripsData && tripsData.rows) {
            setTripsList(tripsData.rows);
            setTripTotal(tripTotal || 0); // fallback is fine
            setTripPages(tripPages || 1);
          } else {
            const list = Array.isArray(tripsData) ? tripsData : [];
            setTripsList(list);
            setTripTotal(list.length);
            setTripPages(1);
          }
        }
        if (data.trucks || data.trailers || data.drivers) {
          setFleet({
            trucks: data.trucks || [],
            trailers: data.trailers || [],
            drivers: data.drivers || []
          });
        }
        if (data.customers) {
          setCustomers(data.customers);
        }
      } else if (tab === "Invoices") {
        const limitStr = invoiceLimit === "all" ? "all" : invoiceLimit;
        const statusParam = invoiceStatusFilter && invoiceStatusFilter !== "all" ? `&status=${encodeURIComponent(invoiceStatusFilter)}` : "";
        
        // Optimize sections to avoid re-fetching static customers if already in memory
        const sections = ["invoices"];
        if (forceRefresh || !arSummary) {
          sections.push("arSummary");
        }
        if (!(customers?.length > 0)) {
          sections.push("customers");
        }

        const queryParams = `limit=${limitStr}&page=${invoicePage}&search=${encodeURIComponent(debouncedInvoiceSearch)}${statusParam}&sections=${sections.join(",")}`;
        
        const workspace = await apiRequest(`/invoices/workspace?${queryParams}`, {}, token);
        const { data } = workspace;

        if (data.invoices) {
          const invoicesData = data.invoices;
          if (invoicesData && invoicesData.rows) {
            setInvoices(invoicesData.rows);
            setInvoiceTotal(invoicesData.total || 0);
            setInvoicePages(invoicesData.pages || 1);
          } else {
            const list = Array.isArray(invoicesData) ? invoicesData : [];
            setInvoices(list);
            setInvoiceTotal(list.length);
            setInvoicePages(1);
          }
        }
        if (data.customers) {
          setCustomers(data.customers);
        }
        if (data.arSummary !== undefined) {
          setArSummary(data.arSummary);
        }
      } else if (tab === "Customers") {
        if (hasPermission("invoices.view")) { setCustomers(await apiRequest("/customers", {}, token)); }
      } else if (tab === "Fleet") {
        const workspace = await apiRequest(`/fleet/workspace`, {}, token);
        const { data } = workspace;

        if (data.trucks || data.trailers || data.drivers) {
          setFleet({
            trucks: data.trucks || [],
            trailers: data.trailers || [],
            drivers: data.drivers || []
          });
        }
        if (data.activeLoads) {
          setLoads(data.activeLoads);
        }
      } else if (tab === "Maintenance") {
        // Optimize sections to avoid re-fetching static fleet and vendors if already in memory
        const sections = ["records", "reminders", "expenses"];
        if (!(fleet.trucks?.length > 0) || !(fleet.trailers?.length > 0)) {
          sections.push("trucks", "trailers");
        }
        if (!(vendorsList?.length > 0)) {
          sections.push("vendors");
        }

        const queryParams = new URLSearchParams({
          sections: sections.join(",")
        });

        const workspace = await apiRequest(`/maintenance/workspace?${queryParams.toString()}`, {}, token);
        const { data } = workspace;

        if (data.records) {
          setMaintenance(data.records);
        }
        if (data.reminders) {
          setMaintenanceReminders(data.reminders);
        }
        if (data.expenses) {
          setExpenses(data.expenses);
        }
        if (data.trucks || data.trailers) {
          setFleet((prev) => ({
            ...prev,
            trucks: data.trucks || prev.trucks,
            trailers: data.trailers || prev.trailers
          }));
        }
        if (data.vendors) {
          setVendorsList(data.vendors);
        }
      } else if (tab === "Reports") {
        if (hasPermission("reports.view")) {
          try {
            const profData = await apiRequest(`/reports/truck-profitability${profitabilityMonth ? `?month=${profitabilityMonth}-01` : ""}`, {}, token);
            setTruckProfitabilityData(Array.isArray(profData) ? profData : (profData?.rows || []));
          } catch (e) {
            console.error("Failed to load truck profitability:", e);
            setTruckProfitabilityData([]);
          }
        }
      }
 else if (tab === "Users") {
        if (canManageUsers) {
          const [usersResult, metaResult] = await Promise.all([apiRequest("/users", {}, token), apiRequest("/users/meta", {}, token)]);
          setUsersList(usersResult);
          setRoleMeta(metaResult);
        }
      }
      if (activeLoadId && !skipActiveLoadRefresh) {
        try {
          const current = await apiRequest(`/loads/${activeLoadId}`, {}, token);
          if (current) { setDrawerDraft(makeLoadDraft(current)); setSelectedLoad(current); }
          else { setActiveLoadId(null); setDrawerDraft(null); setSelectedLoad(null); setLoadHistory([]); setLoadNotes([]); }
        } catch (err) { /* ignore */ }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }

  async function fetchEgressStats() {
    setIsFetchingEgress(true);
    try {
      setEgressStats(await apiRequest("/dashboard/egress-stats", {}, token) || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsFetchingEgress(false);
    }
  }

  async function handleClearEgressStats() {
    if (!window.confirm("Clear all egress tracking statistics?")) return;
    try {
      await apiRequest("/dashboard/egress-stats/clear", { method: "POST" }, token);
      setEgressStats([]);
      showToast("Egress statistics cleared.");
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (dashboardRoleView === "Egress" && token && activeTab === "Dashboard") fetchEgressStats();
  }, [dashboardRoleView, token, activeTab]);

  async function loadData() { await loadTabSpecificData(activeTab); }

  async function refreshInvoicesData() { await loadTabSpecificData("Invoices"); return invoices; }

  async function refreshPortalData() {
    setError("");
    setRefreshing(true);
    try { await loadTabSpecificData(activeTab, true); } catch (err) { setError(err.message); } finally { setRefreshing(false); }
  }

  async function fetchLoadWorkspace(loadId) {
    if (!loadId || !token) return;
    try {
      const workspace = await apiRequest(`/loads/${loadId}/workspace`, {}, token);
      const { data } = workspace;
      if (data.overview) {
        const updatedLoad = data.overview;
        setLoads((prev) => {
          const exists = prev.some((l) => l.id === updatedLoad.id);
          return exists ? prev.map((l) => l.id === updatedLoad.id ? updatedLoad : l) : [...prev, updatedLoad];
        });
        setLoadTableRows((prev) => {
          const exists = prev.some((l) => l.id === updatedLoad.id);
          return exists ? prev.map((l) => l.id === updatedLoad.id ? updatedLoad : l) : [...prev, updatedLoad];
        });
        if (!activeLoadId || Number(activeLoadId) === Number(loadId)) setSelectedLoad(updatedLoad);
      }
      if (data.history) setLoadHistory(data.history);
      if (data.communications) setLoadNotes(data.communications);
      if (data.invoice !== undefined) setActiveLoadInvoice(data.invoice);
      if (data.trips) setActiveLoadTrips(data.trips);
    } catch (err) {
      setError(err.message);
    }
  }

  async function fetchLoadHistory(loadId) {
    await fetchLoadWorkspace(loadId);
  }

  async function fetchLoadNotes(loadId) {
    await fetchLoadWorkspace(loadId);
  }

  async function refreshSingleLoad(loadId) {
    if (!loadId || !token) return;
    const updatedLoad = await apiRequest(`/loads/${loadId}`, {}, token);
    setLoads((prev) => {
      const exists = prev.some((l) => l.id === updatedLoad.id);
      return exists ? prev.map((l) => l.id === updatedLoad.id ? updatedLoad : l) : [...prev, updatedLoad];
    });
    setLoadTableRows((prev) => {
      const exists = prev.some((l) => l.id === updatedLoad.id);
      return exists ? prev.map((l) => l.id === updatedLoad.id ? updatedLoad : l) : [...prev, updatedLoad];
    });
    if (!activeLoadId || Number(activeLoadId) === Number(loadId)) {
      setSelectedLoad(updatedLoad);
      setDrawerDraft(makeLoadDraft(updatedLoad));
    }
    return updatedLoad;
  }

  // Additional functions for fleet management
  const getDriverDefaultTruckId = useCallback((driverId) => {
    const numericId = Number(driverId);
    if (!Number.isInteger(numericId) || numericId <= 0) return "";
    const driver = (fleet.drivers || []).find((item) => Number(item.id) === numericId);
    if (!driver || driver.default_truck_id == null) return "";
    return String(driver.default_truck_id);
  }, [fleet.drivers]);

  const buildLocalDriverTrailerSuggestions = useCallback((driverId, currentLoadId = null) => {
    const numericId = Number(driverId);
    if (!Number.isInteger(numericId) || numericId <= 0) return [];
    const trailerById = new Map((fleet.trailers || []).map((t) => [Number(t.id), t]));
    const activeStages = new Set(loadStages.filter((stage) => !["Delivered", "invoiced", "Cancelled"].includes(stage)));
    const driverLoads = (loads || []).filter((load) => Number(load.assigned_driver) === numericId && load.assigned_trailer != null).map((load) => ({
      trailer_id: Number(load.assigned_trailer),
      trailer_number: load.trailer_number || trailerById.get(Number(load.assigned_trailer))?.trailer_number || `#${load.assigned_trailer}`,
      load_id: load.load_id,
      broker_name: load.broker_name,
      pickup_city: load.pickup_city,
      delivery_city: load.delivery_city,
      used_at: load.delivered_at || load.delivery_datetime || load.updated_at || load.created_at,
      load_row_id: load.id
    }));
    const grouped = new Map();
    for (const entry of driverLoads) {
      const prev = grouped.get(entry.trailer_id);
      if (!prev) { grouped.set(entry.trailer_id, { ...entry, use_count: 1 }); continue; }
      grouped.set(entry.trailer_id, { ...entry, use_count: prev.use_count + 1 });
    }
    const activeByTrailer = new Map();
    for (const load of loads || []) {
      const trailerId = Number(load.assigned_trailer);
      if (!Number.isInteger(trailerId) || trailerId <= 0) continue;
      if (!activeStages.has(load.stage)) continue;
      if (currentLoadId && Number(load.id) === Number(currentLoadId)) continue;
      activeByTrailer.set(trailerId, { active_load_row_id: load.id, active_load_id: load.load_id, active_stage: load.stage });
    }
    return [...grouped.values()]
      .filter((item) => {
        const trObj = trailerById.get(item.trailer_id);
        return trObj ? trObj.status !== "maintenance" && trObj.effective_status !== "maintenance" : true;
      })
      .sort((a, b) => {
      const at = new Date(a.used_at).getTime();
      const bt = new Date(b.used_at).getTime();
      if (at !== bt) return (Number.isFinite(bt) ? bt : 0) - (Number.isFinite(at) ? at : 0);
      return b.use_count - a.use_count;
    }).slice(0, 3).map((item) => ({
      trailer_id: item.trailer_id, trailer_number: item.trailer_number,
      last_used_at: item.used_at, use_count: item.use_count,
      last_load_id: item.load_id, last_broker_name: item.broker_name,
      last_pickup_city: item.pickup_city, last_delivery_city: item.delivery_city,
      ...(activeByTrailer.get(item.trailer_id) || { active_load_row_id: null, active_load_id: null, active_stage: null })
    }));
  }, [fleet.trailers, loads, loadStages]);

  const fetchDriverTrailerSuggestions = useCallback(async (driverId, handlers, currentLoadId = null) => {
    const numericId = Number(driverId);
    if (!Number.isInteger(numericId) || numericId <= 0) { handlers.setSuggestions([]); handlers.setLoading(false); return; }
    handlers.setLoading(true);
    try {
      const query = currentLoadId ? `?current_load_id=${encodeURIComponent(currentLoadId)}` : "";
      const suggestions = await apiRequest(`/loads/driver/${numericId}/trailer-suggestions${query}`, {}, token);
      if (Array.isArray(suggestions) && suggestions.length > 0) handlers.setSuggestions(suggestions);
      else handlers.setSuggestions(buildLocalDriverTrailerSuggestions(numericId, currentLoadId));
    } catch (err) {
      handlers.setSuggestions(buildLocalDriverTrailerSuggestions(numericId, currentLoadId));
    } finally { handlers.setLoading(false); }
  }, [token, buildLocalDriverTrailerSuggestions]);

  useEffect(() => {
    if (!token || !showLoadFormModal) return;
    fetchDriverTrailerSuggestions(newLoad.assigned_driver, {
      setSuggestions: setNewLoadTrailerSuggestions,
      setLoading: setNewLoadSuggestionsLoading
    }).catch((err) => setError(err.message));
  }, [token, showLoadFormModal, newLoad.assigned_driver, fetchDriverTrailerSuggestions]);

  useEffect(() => {
    if (!token || !drawerDraft) {
      setDrawerTrailerSuggestions([]);
      return;
    }
    fetchDriverTrailerSuggestions(drawerDraft.assigned_driver, {
      setSuggestions: setDrawerTrailerSuggestions,
      setLoading: setDrawerSuggestionsLoading
    }, activeLoadId).catch((err) => setError(err.message));
  }, [token, drawerDraft?.assigned_driver, activeLoadId, fetchDriverTrailerSuggestions]);

  function openLoadDrawer(load) {
    setActiveLoadId(load.id);
    setSelectedLoad(load);
    setDrawerDraft(makeLoadDraft(load));
    setLoadNotes([]);
    setNewLoadNote("");
    setEditingNoteId(null);
    setEditingNoteMessage("");
    setRelayDraft({ location: "", new_driver_id: "", new_truck_id: "", note: "" });
  }

  async function openDashboardLoadDetails(item) {
    if (!item) return;
    setError("");
    let found = loads.find((load) => Number(load.id) === Number(item.id) || load.load_id === item.load_id);
    if (!found) {
      try {
        found = item.id ? await apiRequest(`/loads/${item.id}`, {}, token) : (await apiRequest(`/loads?search=${encodeURIComponent(item.load_id)}&limit=1`, {}, token)).rows?.[0];
      } catch (err) { setError(`Could not retrieve load details: ${err.message}`); return; }
    }
    if (!found) { setError(`Could not find load details for ${item.load_id}`); return; }
    navigate(`/loads/${found.id}`);
  }

  function getFleetEffectiveStatus(entityType, item) {
    const activeStages = new Set(loadStages.filter((stage) => !["Delivered", "invoiced", "Cancelled"].includes(stage)));
    const activeLoads = (loads || []).filter((load) => activeStages.has(load.stage));
    if (entityType === "drivers") {
      if (["off_duty", "resigned", "left_company", "terminated"].includes(item.status)) return item.status;
      return activeLoads.some((load) => Number(load.assigned_driver) === Number(item.id)) ? "assigned" : (item.effective_status || item.status);
    }
    if (entityType === "trucks") {
      if (item.status === "maintenance") return "maintenance";
      return activeLoads.some((load) => Number(load.assigned_truck) === Number(item.id)) ? "assigned" : (item.effective_status || item.status);
    }
    if (entityType === "trailers") {
      if (item.status === "maintenance") return "maintenance";
      return activeLoads.some((load) => Number(load.assigned_trailer) === Number(item.id)) ? "assigned" : (item.effective_status || item.status);
    }
    return item.effective_status || item.status;
  }

  function getFleetCounts() {
    const counts = { drivers: { assigned: 0, available: 0, maintenance: 0, total: 0 }, trucks: { assigned: 0, available: 0, maintenance: 0, total: 0 }, trailers: { assigned: 0, available: 0, maintenance: 0, total: 0 } };
    (fleet.drivers || []).forEach(item => {
      const status = getFleetEffectiveStatus("drivers", item);
      if (["maintenance", "off_duty", "resigned", "left_company", "terminated"].includes(status) || ["maintenance", "off_duty", "resigned", "left_company", "terminated"].includes(item.status)) {
        counts.drivers.maintenance++;
      } else {
        counts.drivers.total++;
        if (status === "assigned") counts.drivers.assigned++;
        else if (status === "available") counts.drivers.available++;
      }
    });
    (fleet.trucks || []).forEach(item => {
      const status = getFleetEffectiveStatus("trucks", item);
      if (status === "maintenance" || item.status === "maintenance") counts.trucks.maintenance++;
      else { counts.trucks.total++; if (status === "assigned") counts.trucks.assigned++; else if (status === "available" || status === "idle") counts.trucks.available++; }
    });
    (fleet.trailers || []).forEach(item => {
      const status = getFleetEffectiveStatus("trailers", item);
      if (status === "maintenance" || item.status === "maintenance") counts.trailers.maintenance++;
      else { counts.trailers.total++; if (status === "assigned") counts.trailers.assigned++; else if (status === "available" || status === "idle") counts.trailers.available++; }
    });
    return counts;
  }

  function renderStatusBadge(entityType, item) {
    let text = "Idle", bg = "var(--clr-amber-soft)", color = "var(--clr-amber)";
    const status = getFleetEffectiveStatus(entityType, item);
    if (item.status === "maintenance" || status === "maintenance") { text = "Maintenance"; bg = "var(--clr-danger-soft)"; color = "var(--clr-danger)"; }
    else if (item.status === "off_duty" || status === "off_duty") { text = "Off Duty"; bg = "rgba(0,0,0,0.06)"; color = "var(--ink-muted)"; }
    else if (["resigned", "left_company", "terminated"].includes(item.status) || ["resigned", "left_company", "terminated"].includes(status)) {
      text = (item.status || status).replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      bg = "rgba(100, 116, 139, 0.12)";
      color = "#64748b";
    }
    else if (entityType === "trailers") {
      if (item.tracking_status === "Active") { text = "Active"; bg = "var(--clr-green-soft)"; color = "var(--clr-green)"; }
      else { text = "Idle"; bg = "var(--clr-amber-soft)"; color = "var(--clr-amber)"; }
    } else {
      if (status === "assigned" || status === "in_transit") { text = status === "assigned" ? "Assigned" : "In Transit"; bg = "var(--clr-green-soft)"; color = "var(--clr-green)"; }
      else if (status === "available") { text = "Available"; bg = "var(--clr-blue-soft)"; color = "var(--clr-blue)"; }
      else { text = status.charAt(0).toUpperCase() + status.slice(1); bg = "var(--clr-amber-soft)"; color = "var(--clr-amber)"; }
    }
    return (<span style={{ display: "inline-flex", alignItems: "center", padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", background: bg, color, fontWeight: "bold", fontSize: "0.75rem", textTransform: "capitalize" }}>{text}</span>);
  }

  function getCurrentDriverAssignment(driverId) {
    const numericId = Number(driverId);
    if (!Number.isInteger(numericId) || numericId <= 0) return { truck: "-", trailer: "-" };
    const activeStages = new Set(loadStages.filter((stage) => !["Delivered", "invoiced", "Cancelled"].includes(stage)));
    const activeLoads = (loads || []).filter((load) => activeStages.has(load.stage) && Number(load.assigned_driver) === numericId);
    if (activeLoads.length === 0) return { truck: "-", trailer: "-" };
    const currentLoad = [...activeLoads].sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime())[0];
    const truckFallback = (fleet.trucks || []).find((item) => Number(item.id) === Number(currentLoad.assigned_truck))?.unit_number;
    const trailerFallback = (fleet.trailers || []).find((item) => Number(item.id) === Number(currentLoad.assigned_trailer))?.trailer_number;
    return { truck: currentLoad.truck_unit || truckFallback || "-", trailer: currentLoad.trailer_number || trailerFallback || "-" };
  }

  async function copyDriverInfo(driver) {
    const assignment = getCurrentDriverAssignment(driver.id);
    const text = [`Driver: ${driver.full_name || "-"}`, `Phone: ${driver.phone || "-"}`, `Truck: ${assignment.truck}`, `Trailer: ${assignment.trailer}`].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied driver info to clipboard!");
    } catch (err) {
      setError("Could not copy driver info");
    }
  }

  function handleNewLoadDriverChange(driverId) {
    const defaultTruck = getDriverDefaultTruckId(driverId);
    setNewLoad((s) => ({ ...s, assigned_driver: driverId, assigned_truck: defaultTruck || s.assigned_truck || "" }));
  }

  function handleDrawerDriverChange(driverId) {
    const defaultTruck = getDriverDefaultTruckId(driverId);
    setDrawerDraft((s) => ({ ...s, assigned_driver: driverId, assigned_truck: defaultTruck || s.assigned_truck || "" }));
  }

  function closeLoadDrawer() {
    setActiveLoadId(null); setSelectedLoad(null); setDrawerDraft(null);
    setLoadHistory([]); setLoadNotes([]); setNewLoadNote("");
    setEditingNoteId(null); setEditingNoteMessage("");
    setRelayDraft({ location: "", new_driver_id: "", new_truck_id: "", note: "" });
  }

  function makeLoadDraft(load) {
    const parseAddress = (addr, city) => {
      if (!addr) return { name: "", street: "" };
      const clean = String(addr).trim();
      if (clean.includes("|")) {
        const parts = clean.split("|");
        return { name: parts[0].trim(), street: parts.slice(1).join("|").trim() };
      }
      if (clean.includes(" - ")) {
        const parts = clean.split(" - ");
        if (parts.length === 2 && isNaN(parts[0])) {
          return { name: parts[0].trim(), street: parts[1].trim() };
        }
      }
      return { name: "", street: clean };
    };

    const pu = parseAddress(load.pickup_address, load.pickup_city);
    const del = parseAddress(load.delivery_address, load.delivery_city);

    return {
      load_id: load.load_id || "", internal_load_number: load.internal_load_number || "",
      pu_number: load.pu_number || "",
      broker_name: load.broker_name || "", pickup_city: load.pickup_city || "",
      pickup_address: load.pickup_address || "",
      pickup_location_name: load.pickup_location_name || pu.name,
      pickup_street_address: load.pickup_street_address || pu.street,
      pickup_datetime: isoToDateTimeLocalInput(load.pickup_datetime),
      pickup_window_end: isoToDateTimeLocalInput(load.pickup_window_end), delivery_city: load.delivery_city || "",
      delivery_address: load.delivery_address || "",
      delivery_location_name: load.delivery_location_name || del.name,
      delivery_street_address: load.delivery_street_address || del.street,
      delivery_datetime: isoToDateTimeLocalInput(load.delivery_datetime),
      delivery_window_end: isoToDateTimeLocalInput(load.delivery_window_end),
      rate: load.rate ?? "", currency: load.currency || "USD", miles: load.miles ?? "", empty_miles: load.empty_miles ?? "",
      pars_paps: load.pars_paps ?? "", customs_broker: load.customs_broker || "",
      assigned_truck: load.assigned_truck ?? "", assigned_trailer: load.assigned_trailer ?? "",
      assigned_driver: load.assigned_driver ?? "", stage: load.stage || "Booked",
      is_reefer: load.is_reefer ?? false, is_hazmat: load.is_hazmat ?? false,
      is_team: load.is_team ?? false, is_high_priority: load.is_high_priority ?? false,
      is_border_crossing: load.is_border_crossing ?? false, customer_id: load.customer_id ?? ""
    };
  }

  const VALID_STATES_PROVINCES = new Set([
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
    "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
    "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "AS", "GU", "MP", "PR", "VI",
    "AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"
  ]);

  function extractCityFromAddress(address) {
    if (!address) return "";
    
    // Clean and split by comma
    const parts = address.split(",").map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const cityPart = parts[parts.length - 2];
      const statePart = parts[parts.length - 1];
      
      // Match a 2-letter state/province code (with optional zip/postal code)
      const stateMatch = statePart.match(/\b([A-Z]{2})\b/i);
      if (stateMatch) {
        const stateCode = stateMatch[1].toUpperCase();
        if (VALID_STATES_PROVINCES.has(stateCode)) {
          return `${cityPart}, ${stateCode}`;
        }
      }
      return cityPart;
    }
    
    // If no comma, check if there's a space followed by a 2-letter state code, e.g. "Brantford ON"
    const trimmed = address.trim();
    const spaceParts = trimmed.split(/\s+/);
    if (spaceParts.length >= 2) {
      const lastPart = spaceParts[spaceParts.length - 1];
      const stateMatch = lastPart.match(/^([A-Z]{2})$/i);
      if (stateMatch) {
        const stateCode = stateMatch[1].toUpperCase();
        if (VALID_STATES_PROVINCES.has(stateCode)) {
          const cityPart = spaceParts.slice(0, -1).join(" ");
          return `${cityPart}, ${stateCode}`;
        }
      }
    }
    
    return trimmed;
  }

  function buildLoadPayload(loadInput, fallbackLoadId = null) {
    const pickupStart = parseETDatetimeLocal(loadInput.pickup_datetime);
    const deliveryStart = parseETDatetimeLocal(loadInput.delivery_datetime);
    if (!pickupStart || Number.isNaN(pickupStart.getTime()) || !deliveryStart || Number.isNaN(deliveryStart.getTime())) {
      throw new Error("Pickup and delivery window start times are required");
    }
    let pickupAddr = loadInput.pickup_address?.trim() || "";
    if (loadInput.pickup_location_name !== undefined || loadInput.pickup_street_address !== undefined) {
      const name = loadInput.pickup_location_name?.trim() || "";
      const street = loadInput.pickup_street_address?.trim() || "";
      pickupAddr = (name || street) ? `${name}|${street}` : "";
    }
    let deliveryAddr = loadInput.delivery_address?.trim() || "";
    if (loadInput.delivery_location_name !== undefined || loadInput.delivery_street_address !== undefined) {
      const name = loadInput.delivery_location_name?.trim() || "";
      const street = loadInput.delivery_street_address?.trim() || "";
      deliveryAddr = (name || street) ? `${name}|${street}` : "";
    }
    
    const extractedPickup = extractCityFromAddress(pickupAddr);
    const extractedDelivery = extractCityFromAddress(deliveryAddr);

    let pickupCity = loadInput.pickup_city?.trim() || extractedPickup || "Unknown";
    let deliveryCity = loadInput.delivery_city?.trim() || extractedDelivery || "Unknown";

    // If the address contains a state/province code, and the city input field doesn't have it, append it!
    if (pickupCity && pickupAddr) {
      const stateMatch = pickupAddr.match(/\b([A-Z]{2})\b(?:\s+\d{5}(?:-\d{4})?|\s+[A-Z]\d[A-Z]\s*\d[A-Z]\d)?\s*$/i);
      if (stateMatch) {
        const stateCode = stateMatch[1].toUpperCase();
        if (VALID_STATES_PROVINCES.has(stateCode)) {
          const hasState = new RegExp(`\\b${stateCode}\\b`, 'i').test(pickupCity);
          if (!hasState) {
            pickupCity = `${pickupCity.replace(/[, ]+$/, "")}, ${stateCode}`;
          }
        }
      }
    }

    if (deliveryCity && deliveryAddr) {
      const stateMatch = deliveryAddr.match(/\b([A-Z]{2})\b(?:\s+\d{5}(?:-\d{4})?|\s+[A-Z]\d[A-Z]\s*\d[A-Z]\d)?\s*$/i);
      if (stateMatch) {
        const stateCode = stateMatch[1].toUpperCase();
        if (VALID_STATES_PROVINCES.has(stateCode)) {
          const hasState = new RegExp(`\\b${stateCode}\\b`, 'i').test(deliveryCity);
          if (!hasState) {
            deliveryCity = `${deliveryCity.replace(/[, ]+$/, "")}, ${stateCode}`;
          }
        }
      }
    }

    const brokerName = loadInput.broker_name?.trim() || "Unknown Broker";

    return {
      ...loadInput,
      load_id: loadInput.load_id?.trim() || fallbackLoadId || generateLoadId(),
      internal_load_number: loadInput.internal_load_number?.trim() || null,
      pu_number: loadInput.pu_number?.trim() || null,
      broker_name: brokerName,
      pickup_city: pickupCity,
      pickup_address: pickupAddr || pickupCity || null,
      pickup_datetime: pickupStart.toISOString(),
      pickup_window_end: parseETDatetimeLocal(loadInput.pickup_window_end)?.toISOString() || null,
      delivery_city: deliveryCity,
      delivery_address: deliveryAddr || deliveryCity || null,
      delivery_datetime: deliveryStart.toISOString(),
      delivery_window_end: parseETDatetimeLocal(loadInput.delivery_window_end)?.toISOString() || null,
      rate: Number(loadInput.rate || 0), currency: loadInput.currency || "USD", miles: Number(loadInput.miles || 0), empty_miles: Number(loadInput.empty_miles || 0),
      pars_paps: loadInput.pars_paps?.trim() ? loadInput.pars_paps.trim() : null,
      customs_broker: loadInput.customs_broker?.trim() ? loadInput.customs_broker.trim() : null,
      assigned_truck: loadInput.assigned_truck ? Number(loadInput.assigned_truck) : null,
      assigned_trailer: loadInput.assigned_trailer ? Number(loadInput.assigned_trailer) : null,
      assigned_driver: loadInput.assigned_driver ? Number(loadInput.assigned_driver) : null,
      invoice_submission_target: loadInput.invoice_submission_target || null,
      invoice_submitted_at: parseETDatetimeLocal(loadInput.invoice_submitted_at)?.toISOString() || null,
      customer_id: loadInput.customer_id ? Number(loadInput.customer_id) : null
    };
  }

  // Load CRUD functions
  async function createLoad(e) {
    e.preventDefault();
    setError("");
    try {
      const payload = buildLoadPayload(newLoad);
      const isEditing = editingLoadId !== null;
      const savedId = editingLoadId;
      const res = await apiRequest(isEditing ? `/loads/${editingLoadId}` : "/loads", { method: isEditing ? "PUT" : "POST", body: JSON.stringify(payload) }, token);
      
      // Save notes if any
      const createdOrUpdatedLoad = res;
      if (createdOrUpdatedLoad && createdOrUpdatedLoad.id) {
        const combinedNotes = [];
        if (newLoad.pickup_note?.trim()) combinedNotes.push(`Pickup Note: ${newLoad.pickup_note.trim()}`);
        if (newLoad.delivery_note?.trim()) combinedNotes.push(`Delivery Note: ${newLoad.delivery_note.trim()}`);
        
        const complianceItems = [];
        if (newLoad.is_csa) complianceItems.push("CSA");
        if (newLoad.is_ctpat) complianceItems.push("CTPAT");
        if (newLoad.is_pip) complianceItems.push("PIP");
        if (newLoad.is_tarp) complianceItems.push("TARP");
        if (newLoad.is_over_dimension) complianceItems.push("Over Dimension");
        if (complianceItems.length > 0) {
          combinedNotes.push(`Requirements: ${complianceItems.join(", ")}`);
        }

        if (newLoad.is_appointment_pickup) combinedNotes.push("[Pickup Appointment Required]");
        if (newLoad.is_appointment_delivery) combinedNotes.push("[Delivery Appointment Required]");

        if (combinedNotes.length > 0) {
          const noteMessage = combinedNotes.join("\n");
          await apiRequest("/communications", { method: "POST", body: JSON.stringify({ load_id: createdOrUpdatedLoad.id, message: noteMessage, note_type: "note" }) }, token);
        }

        // Find the trip generated for this load to sync other charges (accessorials)
        try {
          const tripsRes = await apiRequest("/trips?limit=200", {}, token);
          const trip = (tripsRes?.rows || []).find(t => Number(t.load_id) === Number(createdOrUpdatedLoad.id));
          if (trip) {
            // If editing, clear existing accessorials first to avoid duplicates
            if (isEditing) {
              const tripDetails = await apiRequest(`/trips/${trip.id}`, {}, token);
              const currentAccs = tripDetails?.accessorials || [];
              for (const acc of currentAccs) {
                await apiRequest(`/trips/accessorials/${acc.id}`, { method: "DELETE" }, token);
              }
            }
            // Save new list of other charges as trip accessorials
            if (newLoad.other_charges && newLoad.other_charges.length > 0) {
              for (const charge of newLoad.other_charges) {
                await apiRequest(`/trips/${trip.id}/accessorials`, {
                  method: "POST",
                  body: JSON.stringify({
                    type: charge.type || "Other",
                    description: charge.description || "",
                    amount: Number(charge.amount || 0),
                    who_pays: "Broker",
                    include_in_payroll: true
                  })
                }, token);
              }
            }
          }
        } catch (tripErr) {
          console.error("Failed to sync other charges to trip accessorials:", tripErr);
        }
      }

      resetNewLoad();
      setShowLoadFormModal(false);
      if (isEditing && savedId) await refreshSingleLoad(savedId);
      else await loadData();
    } catch (err) { setError(err.message); }
  }

  function resetNewLoad() {
    setNewLoad({
      load_id: "", internal_load_number: "", pu_number: "", broker_name: "", pickup_city: "", pickup_address: "",
      pickup_location_name: "", pickup_street_address: "",
      pickup_datetime: "", pickup_window_end: "", delivery_city: "", delivery_address: "",
      delivery_location_name: "", delivery_street_address: "",
      delivery_datetime: "", delivery_window_end: "", rate: "", currency: "USD", miles: "", empty_miles: "",
      pars_paps: "", customs_broker: "", assigned_truck: "", assigned_trailer: "", assigned_driver: "",
      stage: "Booked", invoice_submission_target: "", invoice_submitted_at: "",
      is_reefer: false, is_hazmat: false, is_team: false, is_high_priority: false, is_border_crossing: false, customer_id: "",
      pickup_note: "", delivery_note: "", is_csa: false, is_ctpat: false, is_pip: false, is_tarp: false, is_over_dimension: false,
      is_appointment_pickup: false, is_appointment_delivery: false,
      other_charges: []
    });
    setEditingLoadId(null);
  }

  async function startEditLoad(load) {
    setError("");
    setEditingLoadId(load.id);
    setExtractionDraft((s) => ({ ...s, load_id: load.load_id || "", internal_load_number: load.internal_load_number || "" }));
    
    // Fetch associated trip to load accessorials
    let existingCharges = [];
    try {
      const tripsRes = await apiRequest("/trips?limit=200", {}, token);
      const trip = (tripsRes?.rows || []).find(t => Number(t.load_id) === Number(load.id));
      if (trip) {
        const tripDetails = await apiRequest(`/trips/${trip.id}`, {}, token);
        existingCharges = (tripDetails?.accessorials || []).map(acc => ({
          id: acc.id,
          type: acc.type,
          description: acc.description,
          amount: acc.amount
        }));
      }
    } catch (err) { console.error("Failed to load existing charges:", err); }

    const parseAddress = (addr) => {
      if (!addr) return { name: "", street: "" };
      const parts = addr.split("|");
      if (parts.length > 1) {
        return { name: parts[0], street: parts[1] };
      }
      return { name: "", street: addr };
    };

    const pu = parseAddress(load.pickup_address);
    const del = parseAddress(load.delivery_address);

    setNewLoad({
      load_id: load.load_id || "", internal_load_number: load.internal_load_number || "",
      pu_number: load.pu_number || "",
      broker_name: load.broker_name || "", pickup_city: load.pickup_city || "",
      pickup_address: load.pickup_address || "",
      pickup_location_name: pu.name, pickup_street_address: pu.street,
      pickup_datetime: isoToDateTimeLocalInput(load.pickup_datetime),
      pickup_window_end: isoToDateTimeLocalInput(load.pickup_window_end), delivery_city: load.delivery_city || "",
      delivery_address: load.delivery_address || "",
      delivery_location_name: del.name, delivery_street_address: del.street,
      delivery_datetime: isoToDateTimeLocalInput(load.delivery_datetime),
      delivery_window_end: isoToDateTimeLocalInput(load.delivery_window_end), rate: load.rate ?? "",
      currency: load.currency || "USD", miles: load.miles ?? "", empty_miles: load.empty_miles ?? "", customs_broker: load.customs_broker || "",
      assigned_truck: load.assigned_truck ?? "", assigned_trailer: load.assigned_trailer ?? "",
      assigned_driver: load.assigned_driver ?? "", stage: load.stage || "Booked",
      invoice_submission_target: load.invoice_submission_target || "",
      invoice_submitted_at: isoToDateTimeLocalInput(load.invoice_submitted_at),
      is_reefer: load.is_reefer ?? false, is_hazmat: load.is_hazmat ?? false, is_team: load.is_team ?? false,
      is_high_priority: load.is_high_priority ?? false, is_border_crossing: load.is_border_crossing ?? false,
      customer_id: load.customer_id ?? "",
      tracking_token: load.tracking_token || "",
      pickup_note: "", delivery_note: "", is_csa: false, is_ctpat: false, is_pip: false, is_tarp: false, is_over_dimension: false,
      is_appointment_pickup: false, is_appointment_delivery: false,
      other_charges: existingCharges
    });
    setShowLoadFormModal(true);
  }

  async function handleCalculateNewLoadMiles() {
    setIsCalculatingMiles(true);
    try {
      const pStreet = newLoad.pickup_street_address || getStreetAddress(newLoad.pickup_address);
      const dStreet = newLoad.delivery_street_address || getStreetAddress(newLoad.delivery_address);
      const p = [pStreet, newLoad.pickup_city].filter(Boolean).join(", ");
      const d = [dStreet, newLoad.delivery_city].filter(Boolean).join(", ");
      const miles = await calculateOSRMiles(p, d, token);
      setNewLoad((prev) => ({ ...prev, miles: String(miles) }));
    } catch (err) { showToast("Auto-Calculate Failed: " + err.message); }
    finally { setIsCalculatingMiles(false); }
  }

  async function handleCalculateDrawerMiles() {
    if (!drawerDraft) return;
    setIsCalculatingMiles(true);
    try {
      const p = [drawerDraft.pickup_address, drawerDraft.pickup_city].filter(Boolean).join(", ");
      const d = [drawerDraft.delivery_address, drawerDraft.delivery_city].filter(Boolean).join(", ");
      const miles = await calculateOSRMiles(p, d, token);
      setDrawerDraft((prev) => ({ ...prev, miles: String(miles) }));
    } catch (err) { showToast("Auto-Calculate Failed: " + err.message); }
    finally { setIsCalculatingMiles(false); }
  }

  async function autoCalculateNewLoadMiles(pickup, delivery) {
    if (!pickup || !delivery) return;
    setIsCalculatingMiles(true);
    try {
      const miles = await calculateOSRMiles(pickup, delivery, token);
      if (miles) {
        setNewLoad((prev) => ({ ...prev, miles: String(miles) }));
      }
    } catch (err) {
      console.warn("Auto-calculate miles failed silently:", err.message);
    } finally {
      setIsCalculatingMiles(false);
    }
  }

  async function autoCalculateDrawerMiles(pickup, delivery) {
    if (!pickup || !delivery) return;
    setIsCalculatingMiles(true);
    try {
      const miles = await calculateOSRMiles(pickup, delivery, token);
      if (miles) {
        setDrawerDraft((prev) => ({ ...prev, miles: String(miles) }));
      }
    } catch (err) {
      console.warn("Auto-calculate miles failed silently:", err.message);
    } finally {
      setIsCalculatingMiles(false);
    }
  }

  async function saveDrawerAssignment() {
    if (!activeLoadId || !drawerDraft) return;
    setError("");
    try {
      if (window.__skipNextDataUpdate) window.__skipNextDataUpdate();
      await apiRequest(`/loads/${activeLoadId}/assign`, { method: "PATCH", body: JSON.stringify({ assigned_truck: drawerDraft.assigned_truck ? Number(drawerDraft.assigned_truck) : null, assigned_trailer: drawerDraft.assigned_trailer ? Number(drawerDraft.assigned_trailer) : null, assigned_driver: drawerDraft.assigned_driver ? Number(drawerDraft.assigned_driver) : null }) }, token);
      const refreshTasks = [refreshSingleLoad(activeLoadId)];
      // Fire-and-forget: dashboard refreshes in background, don't block the save
      if (activeTab === "Dashboard" && hasPermission("dashboard.view")) fetchDashboardData({ silent: true }).catch(() => {});
      await Promise.all(refreshTasks);
    } catch (err) { setError(err.message); }
  }

  async function saveDrawerStage() {
    if (!activeLoadId || !drawerDraft) return;
    setError("");
    try {
      if (window.__skipNextDataUpdate) window.__skipNextDataUpdate();
      await apiRequest(`/loads/${activeLoadId}/stage`, { method: "PATCH", body: JSON.stringify({ stage: drawerDraft.stage }) }, token);
      const refreshTasks = [refreshSingleLoad(activeLoadId), fetchLoadHistory(activeLoadId)];
      // Fire-and-forget: dashboard refreshes in background, don't block the save
      if (activeTab === "Dashboard" && hasPermission("dashboard.view")) fetchDashboardData({ silent: true }).catch(() => {});
      await Promise.all(refreshTasks);
    } catch (err) { setError(err.message); }
  }

  async function updateDashboardLoadStage(loadRowId, stage) {
    if (!loadRowId || !stage) return;
    setUpdatingStageLoadId(loadRowId);
    setError("");
    try {
      if (window.__skipNextDataUpdate) window.__skipNextDataUpdate();
      const updatedLoad = await apiRequest(`/loads/${loadRowId}/stage`, { method: "PATCH", body: JSON.stringify({ stage }) }, token);
      
      // Optimistically update dashboard state so UI shows new stage immediately
      setDashboard((prev) => {
        if (!prev) return prev;
        const patch = (list) => (list || []).map((l) => l.id === Number(loadRowId) ? { ...l, stage } : l);
        return { 
          ...prev, 
          pickups_today: patch(prev.pickups_today), 
          deliveries_today: patch(prev.deliveries_today), 
          active_transit_loads: patch(prev.active_transit_loads) 
        };
      });

      if (Number(loadRowId) === Number(activeLoadId)) {
        const refreshTasks = [refreshSingleLoad(loadRowId), fetchLoadHistory(loadRowId)];
        await Promise.all(refreshTasks);
        if (updatedLoad) {
          setDrawerDraft(makeLoadDraft(updatedLoad));
        }
      }
    } catch (err) { setError(err.message); }
    finally { setUpdatingStageLoadId(null); }
  }

  async function handleDrawerStageChange(nextStage) {
    if (!activeLoadId || !drawerDraft) return;
    if (nextStage === drawerDraft.stage) return;
    setUpdatingStageLoadId(activeLoadId);
    setDrawerDraft((s) => ({ ...s, stage: nextStage }));
    setError("");
    try {
      if (window.__skipNextDataUpdate) window.__skipNextDataUpdate();
      const updatedLoad = await apiRequest(`/loads/${activeLoadId}/stage`, { method: "PATCH", body: JSON.stringify({ stage: nextStage }) }, token);
      const refreshTasks = [refreshSingleLoad(activeLoadId), fetchLoadHistory(activeLoadId)];
      // Fire-and-forget: dashboard refreshes in background, don't block the save
      if (activeTab === "Dashboard" && hasPermission("dashboard.view")) fetchDashboardData({ silent: true }).catch(() => {});
      await Promise.all(refreshTasks);
      if (updatedLoad) {
        setDrawerDraft(makeLoadDraft(updatedLoad));
      }
    } catch (err) { setError(err.message); }
    finally { setUpdatingStageLoadId(null); }
  }

  async function saveDrawerDetails() {
    if (!activeLoadId || !drawerDraft) return;
    setIsSavingDetails(true);
    setError("");
    try {
      // Skip the next WebSocket reload since we refresh data right after save
      if (window.__skipNextDataUpdate) window.__skipNextDataUpdate();
      await apiRequest(`/loads/${activeLoadId}`, { method: "PUT", body: JSON.stringify(buildLoadPayload(drawerDraft, drawerDraft.load_id || generateLoadId())) }, token);
      const refreshTasks = [refreshSingleLoad(activeLoadId), fetchLoadHistory(activeLoadId)];
      // Fire-and-forget: dashboard refreshes in background, don't block the save
      if (activeTab === "Dashboard" && hasPermission("dashboard.view")) fetchDashboardData({ silent: true }).catch(() => {});
      await Promise.all(refreshTasks);
    } catch (err) { setError(err.message); }
    finally { setIsSavingDetails(false); }
  }

  async function deleteLoad(load) {
    if (!canDeleteLoads) return;
    if (!window.confirm(`Delete load ${load.load_id}? This is permanent.`)) return;
    setError("");
    try {
      await apiRequest(`/loads/${load.id}`, { method: "DELETE" }, token);
      await loadData();
      if (activeLoadId === load.id) closeLoadDrawer();
    } catch (err) { setError(err.message); }
  }

  // Fleet CRUD
  async function deleteFleetItem(entity, id, label) {
    if (!canDeleteFleet) return;
    if (!window.confirm(`Delete ${label}? This is permanent.`)) return;
    setError("");
    try { await apiRequest(`/fleet/${entity}/${id}`, { method: "DELETE" }, token); await loadData(); } catch (err) { setError(err.message); }
  }

  async function createTruck(payloadOrEvent) {
    if (payloadOrEvent && payloadOrEvent.preventDefault) payloadOrEvent.preventDefault();
    const data = (payloadOrEvent && !payloadOrEvent.preventDefault) ? payloadOrEvent : newTruck;
    setError("");
    try {
      await apiRequest("/fleet/trucks", {
        method: "POST",
        body: JSON.stringify({
          unit_number: data.unit_number?.trim() || "",
          truck_type: data.truck_type || "cross_border",
          status: data.status || "available",
          vin: data.vin?.trim() ? data.vin.trim() : null,
          plate: data.plate?.trim() ? data.plate.trim() : null,
          tag_number: data.tag_number?.trim() ? data.tag_number.trim() : null
        })
      }, token);
      setNewTruck({ unit_number: "", vin: "", plate: "", tag_number: "", truck_type: "cross_border", status: "available" });
      showToast("Truck created successfully!");
      await loadTabSpecificData("Fleet");
    } catch (err) { setError(err.message); throw err; }
  }

  async function createTrailer(payloadOrEvent) {
    if (payloadOrEvent && payloadOrEvent.preventDefault) payloadOrEvent.preventDefault();
    const data = (payloadOrEvent && !payloadOrEvent.preventDefault) ? payloadOrEvent : newTrailer;
    setError("");
    try {
      await apiRequest("/fleet/trailers", {
        method: "POST",
        body: JSON.stringify({
          trailer_number: data.trailer_number?.trim() || "",
          status: data.status || "available",
          vin: data.vin?.trim() ? data.vin.trim() : null,
          plate: data.plate?.trim() ? data.plate.trim() : null,
          trailer_year: data.trailer_year ? Number(data.trailer_year) : null
        })
      }, token);
      setNewTrailer({ trailer_number: "", vin: "", plate: "", status: "available", trailer_year: "" });
      showToast("Trailer created successfully!");
      await loadTabSpecificData("Fleet");
    } catch (err) { setError(err.message); throw err; }
  }

  async function createDriver(payloadOrEvent) {
    if (payloadOrEvent && payloadOrEvent.preventDefault) payloadOrEvent.preventDefault();
    const data = (payloadOrEvent && !payloadOrEvent.preventDefault) ? payloadOrEvent : newDriver;
    setError("");
    try {
      const payload = {
        full_name: data.full_name?.trim() || "",
        phone: data.phone?.trim() || "",
        email: data.email?.trim() ? data.email.trim() : null,
        status: data.status || "available",
        default_truck_id: data.default_truck_id ? Number(data.default_truck_id) : null,
        pay_type: data.pay_type || "per_mile",
        pay_value: data.pay_value !== undefined && data.pay_value !== "" ? Number(data.pay_value) : 0.65,
        date_of_birth: data.date_of_birth?.trim() ? data.date_of_birth.trim() : null,
        drivers_license: data.drivers_license?.trim() ? data.drivers_license.trim() : null,
        license_expiry: data.license_expiry?.trim() ? data.license_expiry.trim() : null,
        joining_date: data.joining_date?.trim() ? data.joining_date.trim() : null,
        address: data.address?.trim() ? data.address.trim() : null,
        corporation_name: data.corporation_name?.trim() ? data.corporation_name.trim() : null,
        corporation_number: data.corporation_number?.trim() ? data.corporation_number.trim() : null,
        tracker_id: data.tracker_id?.trim() ? data.tracker_id.trim() : null
      };
      await apiRequest("/fleet/drivers", {
        method: "POST",
        body: JSON.stringify(payload)
      }, token);
      setNewDriver({ full_name: "", phone: "", status: "available", default_truck_id: "", pay_type: "per_mile", pay_value: "0.65" });
      showToast("Driver created successfully!");
      await loadTabSpecificData("Fleet");
    } catch (err) { setError(err.message); throw err; }
  }

  function openFleetEdit(entity, item) {
    setEditingFleetItem({ entity, id: item.id });
    if (entity === "trucks") setFleetEditDraft({ unit_number: item.unit_number || "", vin: item.vin || "", plate: item.plate || "", truck_type: item.truck_type || "cross_border", status: item.status || "available" });
    else if (entity === "trailers") setFleetEditDraft({ trailer_number: item.trailer_number || "", vin: item.vin || "", plate: item.plate || "", status: item.status || "available", trailer_year: item.trailer_year ?? "" });
    else if (entity === "drivers") setFleetEditDraft({ full_name: item.full_name || "", phone: item.phone || "", status: item.status || "available", default_truck_id: item.default_truck_id || "", pay_type: item.pay_type || "per_mile", pay_value: item.pay_value ?? "0.65" });
  }

  async function saveFleetEdit(e) {
    e.preventDefault();
    if (!editingFleetItem) return;
    setError("");
    const { entity, id } = editingFleetItem;
    try {
      let body = { ...fleetEditDraft };
      if (entity === "trucks") { body.vin = body.vin.trim() ? body.vin.trim() : null; body.plate = body.plate.trim() ? body.plate.trim() : null; }
      else if (entity === "trailers") { body.vin = body.vin.trim() ? body.vin.trim() : null; body.plate = body.plate.trim() ? body.plate.trim() : null; body.trailer_year = body.trailer_year ? Number(body.trailer_year) : null; }
      else if (entity === "drivers") { body.default_truck_id = body.default_truck_id ? Number(body.default_truck_id) : null; body.pay_value = Number(body.pay_value); }
      await apiRequest(`/fleet/${entity}/${id}`, { method: "PUT", body: JSON.stringify(body) }, token);
      setEditingFleetItem(null);
      setFleetEditDraft({});
      await loadData();
    } catch (err) { setError(err.message); }
  }

  // Maintenance CRUD
  function resetMaintenanceForm() {
    setEditingMaintenanceId(null);
    setNewMaintenance({ service_date: new Date().toISOString().slice(0, 10), unit_number: "", total_amount: "", description: "", odometer: "", vendor_name: "", currency: "CAD" });
  }

  function editMaintenanceRecord(record) {
    setEditingMaintenanceId(record.id);
    setNewMaintenance({ service_date: record.service_date ? String(record.service_date).slice(0, 10) : new Date().toISOString().slice(0, 10), unit_number: record.unit_number || "", total_amount: record.total_amount ?? "", description: record.description || "", odometer: record.odometer ?? "", vendor_name: record.vendor_name || "", currency: record.currency || "USD" });
    setShowMaintenanceModal(true);
  }

  async function createMaintenanceRecord(e) {
    e.preventDefault();
    setError("");
    try {
      const payload = { service_date: newMaintenance.service_date, unit_number: newMaintenance.unit_number.trim(), total_amount: Number(newMaintenance.total_amount), description: newMaintenance.description.trim(), odometer: newMaintenance.odometer === "" ? null : Number(newMaintenance.odometer), vendor_name: newMaintenance.vendor_name?.trim() || null, currency: newMaintenance.currency || "USD" };
      await apiRequest(editingMaintenanceId ? `/maintenance/${editingMaintenanceId}` : "/maintenance", { method: editingMaintenanceId ? "PUT" : "POST", body: JSON.stringify(payload) }, token);
      resetMaintenanceForm();
      setShowMaintenanceModal(false);
      await loadData();
    } catch (err) { setError(err.message); }
  }

  async function deleteMaintenanceRecord(record) {
    if (!canDeleteMaintenance) return;
    if (!window.confirm(`Delete maintenance record for unit ${record.unit_number}? This is permanent.`)) return;
    setError("");
    try { await apiRequest(`/maintenance/${record.id}`, { method: "DELETE" }, token); await loadData(); } catch (err) { setError(err.message); }
  }

  // Invoice CRUD
  function resetInvoiceForm() {
    setEditingInvoiceId(null);
    setNewInvoice({ id: null, internal_load_number: "", broker_name: "", amount_usd: "", amount_cad: "", submitted_to_name: "", submission_target: "", status: "Draft", customer_id: "", due_date: "", submitted_at: "", invoice_type: "broker", service_type: "Repair", service_description: "", vehicle_unit: "", vehicle_vin: "", currency: "CAD", tax_rate: "", discount_amount: "", notes: "", items: [] });
  }

  async function editInvoiceRecord(record) {
    setEditingInvoiceId(record.id || null);
    setNewInvoice({
      id: record.id || null,
      internal_load_number: record.internal_load_number || "",
      broker_name: record.broker_name || "",
      amount_usd: record.amount_usd ?? "",
      amount_cad: record.amount_cad ?? "",
      submitted_to_name: record.submitted_to_name || "",
      submission_target: record.submission_target || "",
      status: record.status || "Draft",
      customer_id: record.customer_id || "",
      due_date: record.due_date ? String(record.due_date).slice(0, 10) : "",
      submitted_at: record.submitted_at ? String(record.submitted_at).slice(0, 10) : "",
      invoice_type: record.invoice_type || "broker",
      service_type: record.service_type || "Repair",
      service_description: record.service_description || "",
      vehicle_unit: record.vehicle_unit || "",
      vehicle_vin: record.vehicle_vin || "",
      currency: record.currency || "CAD",
      tax_rate: record.tax_rate ?? "",
      discount_amount: record.discount_amount ?? "",
      notes: record.notes || "",
      items: record.items || []
    });
    setShowInvoiceModal(true);

    if (record.id) {
      try {
        const fullRecord = await apiRequest(`/invoices/${record.id}`, {}, token);
        if (fullRecord) {
          setNewInvoice({
            id: fullRecord.id || null,
            internal_load_number: fullRecord.internal_load_number || "",
            broker_name: fullRecord.broker_name || "",
            amount_usd: fullRecord.amount_usd ?? "",
            amount_cad: fullRecord.amount_cad ?? "",
            submitted_to_name: fullRecord.submitted_to_name || "",
            submission_target: fullRecord.submission_target || "",
            status: fullRecord.status || "Draft",
            customer_id: fullRecord.customer_id || "",
            due_date: fullRecord.due_date ? String(fullRecord.due_date).slice(0, 10) : "",
            submitted_at: fullRecord.submitted_at ? String(fullRecord.submitted_at).slice(0, 10) : "",
            invoice_type: fullRecord.invoice_type || "broker",
            service_type: fullRecord.service_type || "Repair",
            service_description: fullRecord.service_description || "",
            vehicle_unit: fullRecord.vehicle_unit || "",
            vehicle_vin: fullRecord.vehicle_vin || "",
            currency: fullRecord.currency || "CAD",
            tax_rate: fullRecord.tax_rate ?? "",
            discount_amount: fullRecord.discount_amount ?? "",
            notes: fullRecord.notes || "",
            items: fullRecord.items || []
          });
        }
      } catch (err) {
        setError("Failed to load invoice details: " + err.message);
      }
    }
  }

  async function saveInvoice(e) {
    e.preventDefault();
    setIsSavingInvoice(true);
    setError("");
    try {
      const payload = {
        ...newInvoice,
        amount_usd: newInvoice.amount_usd === "" ? null : Number(newInvoice.amount_usd),
        amount_cad: newInvoice.amount_cad === "" ? null : Number(newInvoice.amount_cad),
        customer_id: newInvoice.customer_id ? Number(newInvoice.customer_id) : null,
        tax_rate: newInvoice.tax_rate === "" ? 0 : Number(newInvoice.tax_rate),
        discount_amount: newInvoice.discount_amount === "" ? 0 : Number(newInvoice.discount_amount),
        items: newInvoice.items || []
      };
      await apiRequest(editingInvoiceId ? `/invoices/${editingInvoiceId}` : "/invoices", { method: editingInvoiceId ? "PUT" : "POST", body: JSON.stringify(payload) }, token);
      resetInvoiceForm();
      setShowInvoiceModal(false);
      await loadTabSpecificData("Invoices");
    } catch (err) { setError(err.message); }
    finally { setIsSavingInvoice(false); }
  }

  async function deleteInvoice(invoice) {
    if (!canDeleteInvoices) return;
    if (!window.confirm(`Delete invoice for ${invoice.broker_name}?`)) return;
    setError("");
    try { await apiRequest(`/invoices/${invoice.id}`, { method: "DELETE" }, token); await loadTabSpecificData("Invoices"); } catch (err) { setError(err.message); }
  }

  async function downloadInvoicePdf(invoiceId) {
    setError("");
    try {
      const res = await fetch(buildApiUrl(`/invoices/${invoiceId}/pdf?t=${Date.now()}`), { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Failed to download PDF");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const inv = invoices.find(i => Number(i.id) === Number(invoiceId));
      const loadNumber = inv?.internal_load_number || "";
      a.download = loadNumber ? `RE${loadNumber}.pdf` : `invoice-${invoiceId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  }

  async function downloadLoadPreviewPdf(loadRowId) {
    if (!loadRowId) return;
    setError("");
    try {
      const res = await fetch(buildApiUrl(`/loads/${loadRowId}/preview-pdf?t=${Date.now()}`), { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Failed to download PDF");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const ld = (loads || []).find(l => Number(l.id) === Number(loadRowId));
      const loadNumber = ld?.internal_load_number || "";
      a.download = loadNumber ? `RE${loadNumber}.pdf` : `invoice-load-${loadRowId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  }

  // Customer CRUD
  function resetCustomerForm() {
    setEditingCustomerId(null);
    setNewCustomer({ id: null, name: "", contact_info: "", address: "", payment_terms: "30", credit_limit: "0", insurance_requirements: "", claims_history: "" });
  }

  function editCustomerRecord(customer) {
    setEditingCustomerId(customer.id);
    setNewCustomer({ id: customer.id, name: customer.name || "", contact_info: customer.contact_info || "", address: customer.address || "", payment_terms: customer.payment_terms || "30", credit_limit: customer.credit_limit || "0", insurance_requirements: customer.insurance_requirements || "", claims_history: customer.claims_history || "" });
    setShowCustomerModal(true);
  }

  async function saveCustomer(e) {
    e.preventDefault();
    setError("");
    try {
      const payload = { ...newCustomer, credit_limit: Number(newCustomer.credit_limit), payment_terms: String(newCustomer.payment_terms) };
      await apiRequest(editingCustomerId ? `/customers/${editingCustomerId}` : "/customers", { method: editingCustomerId ? "PUT" : "POST", body: JSON.stringify(payload) }, token);
      resetCustomerForm();
      setShowCustomerModal(false);
      await loadTabSpecificData("Customers");
    } catch (err) { setError(err.message); }
  }

  async function deleteCustomer(customer) {
    if (!window.confirm(`Delete customer ${customer.name}?`)) return;
    setError("");
    try { await apiRequest(`/customers/${customer.id}`, { method: "DELETE" }, token); setCustomers((prev) => prev.filter((c) => c.id !== customer.id)); } catch (err) { setError(err.message); }
  }

  async function mergeCustomers(sourceCustomerId, targetCustomerId) {
    setError("");
    try {
      await apiRequest("/customers/merge", {
        method: "POST",
        body: JSON.stringify({ sourceCustomerId, targetCustomerId })
      }, token);
      await loadTabSpecificData("Customers");
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  // Expense CRUD
  function resetExpenseForm() {
    setEditingExpenseId(null);
    setNewExpense({ id: null, category: "Fuel", amount: "", date: new Date().toISOString().slice(0, 10), unit_number: "", description: "", vendor_name: "", currency: "CAD" });
  }

  function editExpenseRecord(record) {
    setEditingExpenseId(record.id);
    setNewExpense({ id: record.id, category: record.category || "Fuel", amount: record.amount ?? "", date: record.date ? String(record.date).slice(0, 10) : new Date().toISOString().slice(0, 10), unit_number: record.unit_number || "", description: record.description || "", vendor_name: record.vendor_name || "", currency: record.currency || "USD" });
    setShowExpenseModal(true);
  }

  async function saveExpenseRecord(e) {
    e.preventDefault();
    setError("");
    try {
      const payload = { category: newExpense.category, amount: Number(newExpense.amount), date: newExpense.date, unit_number: newExpense.unit_number || null, description: newExpense.description, vendor_name: newExpense.vendor_name?.trim() || null, currency: newExpense.currency || "USD" };
      await apiRequest(editingExpenseId ? `/expenses/${editingExpenseId}` : "/expenses", { method: editingExpenseId ? "PUT" : "POST", body: JSON.stringify(payload) }, token);
      resetExpenseForm();
      setShowExpenseModal(false);
      await loadTabSpecificData("Maintenance");
    } catch (err) { setError(err.message); }
  }

  async function deleteExpense(expense) {
    if (!window.confirm(`Delete expense ${expense.description || expense.category}?`)) return;
    setError("");
    try { await apiRequest(`/expenses/${expense.id}`, { method: "DELETE" }, token); setExpenses((prev) => prev.filter((e) => e.id !== expense.id)); } catch (err) { setError(err.message); }
  }

  // Reminder CRUD
  async function createReminder(e) {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/maintenance/reminders", { method: "POST", body: JSON.stringify(newReminder) }, token);
      setNewReminder({ unit_number: "", service_type: "", due_date: "", due_odometer: "", notes: "" });
      setShowReminderModal(false);
      await loadTabSpecificData("Maintenance");
    } catch (err) { setError(err.message); }
  }

  async function completeReminder(reminder) {
    try {
      await apiRequest(`/maintenance/reminders/${reminder.id}`, { method: "PATCH", body: JSON.stringify({ is_completed: true }) }, token);
      await loadTabSpecificData("Maintenance");
    } catch (err) { setError(err.message); }
  }

  async function deleteReminder(reminder) {
    if (!window.confirm(`Delete reminder "${reminder.service_type}" for unit ${reminder.unit_number}?`)) return;
    try { await apiRequest(`/maintenance/reminders/${reminder.id}`, { method: "DELETE" }, token); await loadTabSpecificData("Maintenance"); } catch (err) { setError(err.message); }
  }

  // Load notes
  async function addLoadNote() {
    if (!activeLoadId || !newLoadNote.trim()) return;
    try {
      await apiRequest("/communications", { method: "POST", body: JSON.stringify({ load_id: activeLoadId, message: newLoadNote.trim(), note_type: "note" }) }, token);
      setNewLoadNote("");
      await fetchLoadNotes(activeLoadId);
    } catch (err) { setError(err.message); }
  }

  async function saveLoadNoteEdit(noteId) {
    try {
      await apiRequest(`/communications/${noteId}`, { method: "PUT", body: JSON.stringify({ message: editingNoteMessage }) }, token);
      setEditingNoteId(null);
      setEditingNoteMessage("");
      await fetchLoadNotes(activeLoadId);
    } catch (err) { setError(err.message); }
  }

  async function deleteLoadNote(note) {
    if (!window.confirm("Delete this note?")) return;
    try { await apiRequest(`/communications/${note.id}`, { method: "DELETE" }, token); await fetchLoadNotes(activeLoadId); } catch (err) { setError(err.message); }
  }

  // Relay handoff
  async function handleRelayHandoff(e) {
    e.preventDefault();
    if (!activeLoadId || !relayDraft.location || !relayDraft.new_driver_id) return;
    setError("");
    try {
      if (window.__skipNextDataUpdate) window.__skipNextDataUpdate();
      await apiRequest(`/loads/${activeLoadId}/relay-handoff`, { method: "PATCH", body: JSON.stringify({ location: relayDraft.location, new_driver_id: Number(relayDraft.new_driver_id), new_truck_id: relayDraft.new_truck_id ? Number(relayDraft.new_truck_id) : null, note: relayDraft.note }) }, token);
      await Promise.all([refreshSingleLoad(activeLoadId), fetchLoadHistory(activeLoadId)]);
      setRelayDraft({ location: "", new_driver_id: "", new_truck_id: "", note: "" });
    } catch (err) { setError(err.message); }
  }

  // Trailer switch
  async function handleTrailerSwitch(e) {
    e.preventDefault();
    if (!activeLoadId || !relayDraft.new_trailer_id) return;
    setError("");
    try {
      if (window.__skipNextDataUpdate) window.__skipNextDataUpdate();
      await apiRequest(`/loads/${activeLoadId}/switch-trailer`, { method: "PATCH", body: JSON.stringify({ new_trailer_id: Number(relayDraft.new_trailer_id) }) }, token);
      await Promise.all([refreshSingleLoad(activeLoadId), fetchLoadHistory(activeLoadId)]);
      setRelayDraft((prev) => ({ ...prev, new_trailer_id: "" }));
    } catch (err) { setError(err.message); }
  }

  // Load drawer displayed notes & history
  const displayedLoadNotes = useMemo(() => {
    return [...loadNotes].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [loadNotes]);

  const assignmentHistoryEntries = useMemo(() => {
    return loadHistory.filter((h) => h.history_type === "assignment" || !h.history_type);
  }, [loadHistory]);

  const stageHistoryEntries = useMemo(() => {
    return loadHistory.filter((h) => h.history_type === "stage");
  }, [loadHistory]);

  const assignmentHistoryCount = useMemo(() => assignmentHistoryEntries.length, [assignmentHistoryEntries]);
  const stageHistoryCount = useMemo(() => stageHistoryEntries.length, [stageHistoryEntries]);

  // Copy schedule
  const getSelectedDateForSchedule = useCallback(() => {
    const nowEtDate = new Date().toLocaleDateString("en-CA", ET_OPTS);
    if (dashboardWindow === "custom") return dashboardDate;
    if (dashboardWindow === "today") return nowEtDate;
    if (dashboardWindow === "tomorrow") {
      const tomorrow = new Date(`${nowEtDate}T00:00:00`);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return tomorrow.toISOString().slice(0, 10);
    }
    return nowEtDate;
  }, [dashboardWindow, dashboardDate]);

  async function handleCopySchedule(type) {
    const targetDate = getSelectedDateForSchedule();
    const matchesSelectedWindow = (dateStr) => {
      if (!dateStr) return false;
      const localKey = formatLocalDateKey(dateStr);
      const nowEtDate = new Date().toLocaleDateString("en-CA", ET_OPTS);
      if (dashboardWindow === "custom") return localKey === dashboardDate;
      if (dashboardWindow === "today") return localKey === nowEtDate;
      if (dashboardWindow === "tomorrow") {
        const tomorrow = new Date(`${nowEtDate}T00:00:00`);
        tomorrow.setDate(tomorrow.getDate() + 1);
        return localKey === tomorrow.toISOString().slice(0, 10);
      }
      if (dashboardWindow === "7d") {
        const start = new Date(`${nowEtDate}T00:00:00`);
        const end = new Date(start);
        end.setDate(end.getDate() + 7);
        return localKey && localKey >= nowEtDate && localKey < end.toISOString().slice(0, 10);
      }
      return true;
    };
    const activeLoadsForCopy = (loads || []).filter((load) => {
      const s = (load.stage || "").toLowerCase();
      return !["cancelled", "delivered", "invoiced"].includes(s);
    });
    const pickups = activeLoadsForCopy.filter((load) => matchesSelectedWindow(load.pickup_datetime));
    const deliveries = activeLoadsForCopy.filter((load) => matchesSelectedWindow(load.delivery_datetime));
    const formatLoadSection = (title, items, isPickup) => {
      if (items.length === 0) return "";
      const groups = {};
      for (const item of items) {
        const key = isPickup ? item.pickup_datetime : item.delivery_datetime;
        const dateKey = key ? formatLocalDateKey(key) : "NO_DATE";
        if (!groups[dateKey]) groups[dateKey] = [];
        groups[dateKey].push(item);
      }
      const sortedDateKeys = Object.keys(groups).sort((a, b) => a === "NO_DATE" ? 1 : b === "NO_DATE" ? -1 : a.localeCompare(b));
      const sectionTexts = [];
      for (const dateKey of sortedDateKeys) {
        const items_ = groups[dateKey];
        const sortedItems = [...items_].sort((a, b) => {
          const tA = isPickup ? a.pickup_datetime : a.delivery_datetime;
          const tB = isPickup ? b.pickup_datetime : b.delivery_datetime;
          if (!tA && !tB) return 0; if (!tA) return 1; if (!tB) return -1;
          return new Date(tA).getTime() - new Date(tB).getTime();
        });
        const withTime = [], withoutTime = [];
        for (const item of sortedItems) {
          const cityState = formatCityState(isPickup ? item.pickup_city : item.delivery_city);
          const trailer = item.trailer_number || "";
          const trailerText = `Trailer ${String(trailer).trim() || "N/A"}`;
          const time = isPickup ? item.pickup_datetime : item.delivery_datetime;
          if (time) withTime.push(`${formatTime12h(time)} | ${cityState} | ${trailerText}`);
          else withoutTime.push(`${cityState} | ${trailerText}`);
        }
        let groupText = `${title} - ${dateKey === "NO_DATE" ? "NO DATE" : formatHeaderDate(dateKey)}`;
        if (withTime.length > 0) groupText += "\n\n" + withTime.join("\n\n");
        if (withoutTime.length > 0) groupText += "\n\nNO APPOINTMENT TIME\n\n" + withoutTime.join("\n\n");
        sectionTexts.push(groupText);
      }
      return sectionTexts.join("\n\n");
    };
    let textToCopy = "";
    if (type === "pickups") textToCopy = formatLoadSection("PICKUPS", pickups, true);
    else if (type === "deliveries") textToCopy = formatLoadSection("DELIVERIES", deliveries, false);
    else {
      const p = formatLoadSection("PICKUPS", pickups, true);
      const d = formatLoadSection("DELIVERIES", deliveries, false);
      textToCopy = p && d ? `${p}\n\n${d}` : (p || d || "");
    }
    if (!textToCopy) textToCopy = `NO ACTIVE ${type === "pickups" ? "PICKUPS" : "DELIVERIES"} - ${formatHeaderDate(targetDate)}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      showToast("Schedule copied successfully");
    } catch (err) { setError("Could not copy schedule to clipboard"); }
  }

  // User management
  async function saveUser(e) {
    e.preventDefault();
    setError("");
    try {
      const payload = { ...userForm };
      if (editingUserId) {
        const passwordToUpdate = payload.password;
        delete payload.password; // Do not send password to main update route
        await apiRequest(`/users/${editingUserId}`, { method: "PUT", body: JSON.stringify(payload) }, token);
        if (passwordToUpdate) {
          await apiRequest(`/users/${editingUserId}/password`, { method: "PUT", body: JSON.stringify({ password: passwordToUpdate }) }, token);
        }
      } else {
        await apiRequest("/users", { method: "POST", body: JSON.stringify(payload) }, token);
      }
      resetUserForm();
      await loadUserManagementData();
    } catch (err) { setError(err.message); }
  }

  function editUser(user) {
    setEditingUserId(user.id);
    setUserForm({ name: user.name || "", email: user.email || "", password: "", role: user.role || "dispatcher", whatsapp_number: user.whatsapp_number || "", is_active: user.is_active !== false });
  }

  async function saveRolePermissions(roleCode) {
    setError("");
    try {
      await apiRequest(`/users/roles/${roleCode}/permissions`, { method: "PUT", body: JSON.stringify({ permissions: rolePermissionDrafts[roleCode] || [] }) }, token);
      showToast(`Permissions saved for role ${roleCode}`);
    } catch (err) { setError(err.message); }
  }

  function openCreateLoadForm() {
    resetNewLoad();
    setShowLoadFormModal(true);
  }

  // Egress relay draft (within extraction)
  const [pdfRelayDraft, setPdfRelayDraft] = useState({ location: "", new_driver_id: "", new_truck_id: "", note: "" });

  async function downloadSoaPdf(customerId, customerName) {
    setError("");
    try {
      const res = await fetch(buildApiUrl(`/customers/${customerId}/soa?t=${Date.now()}`), { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Failed to download SOA");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SOA-${customerName.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  }

  async function fetchReportPreview() {
    setReportPreviewLoading(true);
    try {
      const body = {
        window: reportDraft.window,
        date_from: reportDraft.date_from || undefined,
        date_to: reportDraft.date_to || undefined,
        stage: reportDraft.stage || undefined,
        currency: reportDraft.currency || undefined,
        broker_name: reportDraft.broker_name || undefined,
        pickup_city: reportDraft.pickup_city || undefined,
        delivery_city: reportDraft.delivery_city || undefined,
        driver_id: reportDraft.driver_id ? Number(reportDraft.driver_id) : undefined,
        truck_id: reportDraft.truck_id ? Number(reportDraft.truck_id) : undefined,
        trailer_id: reportDraft.trailer_id ? Number(reportDraft.trailer_id) : undefined
      };
      const data = await apiRequest("/reports/loads/view", {
        method: "POST",
        body: JSON.stringify(body)
      }, token);
      setReportPreview(data?.rows || []);
    } catch (err) { setError(err.message); } finally { setReportPreviewLoading(false); }
  }

  async function generateReport() {
    setReportLoading(true);
    try {
      const body = {
        window: reportDraft.window,
        date_from: reportDraft.date_from || undefined,
        date_to: reportDraft.date_to || undefined,
        stage: reportDraft.stage || undefined,
        currency: reportDraft.currency || undefined,
        broker_name: reportDraft.broker_name || undefined,
        pickup_city: reportDraft.pickup_city || undefined,
        delivery_city: reportDraft.delivery_city || undefined,
        driver_id: reportDraft.driver_id ? Number(reportDraft.driver_id) : undefined,
        truck_id: reportDraft.truck_id ? Number(reportDraft.truck_id) : undefined,
        trailer_id: reportDraft.trailer_id ? Number(reportDraft.trailer_id) : undefined
      };
      const res = await fetch(buildApiUrl("/reports/loads/pdf"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new Error("Failed to generate report");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `load-report-${Date.now()}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); } finally { setReportLoading(false); }
  }

  async function fetchTrips() {
    setTripsLoading(true);
    try {
      await loadTabSpecificData("Trips", true);
    } catch (err) {
      setError(err.message);
    } finally {
      setTripsLoading(false);
    }
  }

  async function fetchTripDetails(id) {
    try {
      const workspace = await apiRequest(`/trips/${id}/workspace`, {}, token);
      return workspace.data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function handleUpdateTrip(tripId, fields) {
    setError("");
    try {
      const data = await apiRequest(`/trips/${tripId}`, {
        method: "PATCH",
        body: JSON.stringify(fields)
      }, token);
      showToast("Trip operational details updated!");
      await fetchTrips();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function addTripStop(tripId, stopData) {
    setError("");
    try {
      const data = await apiRequest(`/trips/${tripId}/stops`, {
        method: "POST",
        body: JSON.stringify(stopData)
      }, token);
      showToast("Stop added to dispatch route!");
      await fetchTrips();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function updateTripStop(stopId, stopData) {
    setError("");
    try {
      const data = await apiRequest(`/trips/stops/${stopId}`, {
        method: "PATCH",
        body: JSON.stringify(stopData)
      }, token);
      showToast("Stop details updated!");
      await fetchTrips();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function deleteTripStop(stopId) {
    setError("");
    try {
      const data = await apiRequest(`/trips/stops/${stopId}`, {
        method: "DELETE"
      }, token);
      showToast("Stop removed from dispatch!");
      await fetchTrips();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function reorderTripStops(tripId, orderedIds) {
    setError("");
    try {
      await apiRequest(`/trips/${tripId}/stops/reorder`, {
        method: "PUT",
        body: JSON.stringify({ orderedIds })
      }, token);
      showToast("Stop sequence updated!");
      await fetchTrips();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function addTripEmptyMiles(tripId, data) {
    setError("");
    try {
      const record = await apiRequest(`/trips/${tripId}/empty-miles`, {
        method: "POST",
        body: JSON.stringify(data)
      }, token);
      showToast("Empty miles added!");
      await fetchTrips();
      return record;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function deleteTripEmptyMiles(id) {
    setError("");
    try {
      const record = await apiRequest(`/trips/empty-miles/${id}`, {
        method: "DELETE"
      }, token);
      showToast("Empty miles removed!");
      await fetchTrips();
      return record;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function addTripAccessorial(tripId, data) {
    setError("");
    try {
      const record = await apiRequest(`/trips/${tripId}/accessorials`, {
        method: "POST",
        body: JSON.stringify(data)
      }, token);
      showToast("Accessorial added!");
      await fetchTrips();
      return record;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function deleteTripAccessorial(id) {
    setError("");
    try {
      const record = await apiRequest(`/trips/accessorials/${id}`, {
        method: "DELETE"
      }, token);
      showToast("Accessorial removed!");
      await fetchTrips();
      return record;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function addTripDeduction(tripId, data) {
    setError("");
    try {
      const record = await apiRequest(`/trips/${tripId}/deductions`, {
        method: "POST",
        body: JSON.stringify(data)
      }, token);
      showToast("Deduction added!");
      await fetchTrips();
      return record;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function deleteTripDeduction(id) {
    setError("");
    try {
      const record = await apiRequest(`/trips/deductions/${id}`, {
        method: "DELETE"
      }, token);
      showToast("Deduction removed!");
      await fetchTrips();
      return record;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function handleCreateTrip(loadId) {
    setError("");
    try {
      await apiRequest("/trips", {
        method: "POST",
        body: JSON.stringify({ load_id: loadId })
      }, token);
      showToast("Load dispatched successfully! Trip created.");
      await Promise.all([
        loadTabSpecificData("Loads"),
        loadTabSpecificData("Trips")
      ]);
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function handleDeleteTrip(tripId) {
    setError("");
    try {
      await apiRequest(`/trips/${tripId}`, {
        method: "DELETE"
      }, token);
      showToast("Trip deleted successfully!");
      await Promise.all([
        loadTabSpecificData("Loads"),
        loadTabSpecificData("Trips")
      ]);
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function handleSplitTrip(tripId, splitData) {
    setError("");
    try {
      await apiRequest(`/trips/${tripId}/split`, {
        method: "POST",
        body: JSON.stringify(splitData)
      }, token);
      showToast("Trip split successfully!");
      await loadData();
      await fetchTrips();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function fetchPendingPayroll() {
    setPayrollLoading(true);
    try {
      const data = await apiRequest("/trips/payroll/pending", {}, token);
      setPendingPayroll(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setPayrollLoading(false);
    }
  }

  async function fetchApprovedPayroll() {
    setPayrollLoading(true);
    try {
      const data = await apiRequest("/trips/payroll/approved", {}, token);
      setApprovedPayroll(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setPayrollLoading(false);
    }
  }

  async function approveDriverPayroll(tripId) {
    setError("");
    try {
      await apiRequest(`/trips/${tripId}/payroll/approve`, { method: "POST" }, token);
      showToast("Payroll approved and locked!");
      await fetchPendingPayroll();
      await fetchApprovedPayroll();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function updatePayrollAdjustments(tripId, adjustments) {
    setError("");
    try {
      const data = await apiRequest(`/trips/${tripId}/payroll/adjust`, {
        method: "PATCH",
        body: JSON.stringify(adjustments)
      }, token);
      showToast("Settlement updated successfully!");
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

    async function fetchStatements() {
    setStatementsLoading(true);
    try {
      const data = await apiRequest("/statements", {}, token);
      setStatementsList(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setStatementsLoading(false);
    }
  }

  async function fetchCompileTrips(driverId, startDate, endDate) {
    setError("");
    try {
      const data = await apiRequest(
        `/statements/compile-trips?driverId=${driverId}&startDate=${startDate}&endDate=${endDate}`,
        {},
        token
      );
      return data || [];
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function createStatement(statementData) {
    setError("");
    try {
      const data = await apiRequest("/statements", {
        method: "POST",
        body: JSON.stringify(statementData)
      }, token);
      showToast("Pay statement generated successfully!");
      await fetchStatements();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function deleteStatement(statementId) {
    setError("");
    try {
      await apiRequest(`/statements/${statementId}`, { method: "DELETE" }, token);
      showToast("Pay statement deleted successfully.");
      await fetchStatements();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function updateStatementStatus(statementId, status) {
    setError("");
    try {
      const data = await apiRequest(`/statements/${statementId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      }, token);
      showToast(`Statement status updated to ${status}.`);
      await fetchStatements();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function fetchOwnerOpStatements() {
    setOwnerOpStatementsLoading(true);
    try {
      const data = await apiRequest("/statements/owner-op", {}, token);
      setOwnerOpStatementsList(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setOwnerOpStatementsLoading(false);
    }
  }

  async function fetchCompileOwnerOpLoads(startDate, endDate, driverId) {
    setError("");
    try {
      let url = `/statements/owner-op/compile-loads?startDate=${startDate}&endDate=${endDate}`;
      if (driverId) {
        url += `&driverId=${driverId}`;
      }
      const data = await apiRequest(url, {}, token);
      return data || [];
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function createOwnerOpStatement(statementData) {
    setError("");
    try {
      const data = await apiRequest("/statements/owner-op", {
        method: "POST",
        body: JSON.stringify(statementData)
      }, token);
      showToast("Owner-Op statement saved successfully!");
      await fetchOwnerOpStatements();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function updateOwnerOpStatement(id, statementData) {
    setError("");
    try {
      const data = await apiRequest(`/statements/owner-op/${id}`, {
        method: "PUT",
        body: JSON.stringify(statementData)
      }, token);
      showToast("Owner-Op statement updated successfully!");
      await fetchOwnerOpStatements();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function deleteOwnerOpStatement(statementId) {
    setError("");
    try {
      await apiRequest(`/statements/owner-op/${statementId}`, { method: "DELETE" }, token);
      showToast("Owner-Op statement deleted successfully.");
      await fetchOwnerOpStatements();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function updateOwnerOpStatementStatus(statementId, status) {
    setError("");
    try {
      const data = await apiRequest(`/statements/owner-op/${statementId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      }, token);
      showToast(`Statement status updated to ${status}.`);
      await fetchOwnerOpStatements();
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function handleRevertToSingleLeg(load) {
    setError("");
    try {
      const payload = buildLoadPayload({
        ...load,
        is_split: false,
        pickup_datetime: isoToDateTimeLocalInput(load.pickup_datetime),
        pickup_window_end: isoToDateTimeLocalInput(load.pickup_window_end),
        delivery_datetime: isoToDateTimeLocalInput(load.delivery_datetime),
        delivery_window_end: isoToDateTimeLocalInput(load.delivery_window_end),
        invoice_submitted_at: isoToDateTimeLocalInput(load.invoice_submitted_at)
      });
      await apiRequest(`/loads/${load.id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      }, token);
      showToast("Reverted to single load!");
      await loadData();
      await fetchTrips();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  const [frequentAddresses, setFrequentAddresses] = useState([]);

  const fetchAddresses = useCallback(async () => {
    if (!token) return;
    try {
      const list = await apiRequest("/addresses", {}, token);
      setFrequentAddresses(list || []);
    } catch (err) {
      console.error("Failed to fetch frequent addresses:", err);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchAddresses();
    }
  }, [token, fetchAddresses]);

  async function saveFrequentAddress(name, address, city) {
    if (!token) return;
    try {
      const newAddr = await apiRequest("/addresses", {
        method: "POST",
        body: JSON.stringify({ name, address, city })
      }, token);
      setFrequentAddresses(prev => [...prev, newAddr].sort((a, b) => a.name.localeCompare(b.name)));
      return newAddr;
    } catch (err) {
      setError("Failed to save frequent address: " + err.message);
      throw err;
    }
  }

  async function deleteFrequentAddress(id) {
    if (!token) return;
    try {
      await apiRequest(`/addresses/${id}`, { method: "DELETE" }, token);
      setFrequentAddresses(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      setError("Failed to delete frequent address: " + err.message);
      throw err;
    }
  }

  async function updateFrequentAddress(id, name, address, city) {
    if (!token) return;
    try {
      const updated = await apiRequest(`/addresses/${id}`, { method: "PUT", body: JSON.stringify({ name, address, city }) }, token);
      setFrequentAddresses(prev => prev.map(a => a.id === id ? updated : a).sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      setError("Failed to update frequent address: " + err.message);
      throw err;
    }
  }

  const contextValue = {
    // Auth
    token, setToken, user, setUser, toastMessage, toastType, showToast, apiRequest,
    // Core state
    activeTab, setActiveTab, maintenanceSubTab, setMaintenanceSubTab,
    dashboard, setDashboard, loads, setLoads, loadTableRows, setLoadTableRows,
    invoices, setInvoices, fleet, setFleet, maintenance, setMaintenance,
    maintenanceReminders, setMaintenanceReminders,
    customers, setCustomers, expenses, setExpenses,
    // Dashboard
    dashboardWindow, setDashboardWindow, dashboardDate, setDashboardDate,
    dashboardViewMode, setDashboardViewMode,
    dashboardRefreshing, setDashboardRefreshing,
    dashboardRefreshCountdown, setDashboardRefreshCountdown,
    dashboardRoleView, setDashboardRoleView,
    ownerSummaryData, setOwnerSummaryData,
    accountantSummaryData, setAccountantSummaryData,
    egressStats, setEgressStats, isFetchingEgress,
    scheduleData, setScheduleData,
    scheduleDateMode, setScheduleDateMode,
    scheduleCustomDate, setScheduleCustomDate,
    scheduleLoading, scheduleSearch, setScheduleSearch,
    scheduleFilterBroker, setScheduleFilterBroker,
    scheduleFilterDriver, setScheduleFilterDriver,
    scheduleFilterStatus, setScheduleFilterStatus,
    scheduleFilterCountry, setScheduleFilterCountry,
    scheduleFilterTimeRange, setScheduleFilterTimeRange,
    scheduleGrouping, setScheduleGrouping,
    scheduleRefreshCountdown, setScheduleRefreshCountdown,
    // Schedule helper (not state but used by dashboard)
    filteredScheduleLists, formatScheduleTime, getLoadStatusColor,
    processGroupAndSort, exportScheduleToExcel, renderScheduleSection,
    getSelectedDateForSchedule, handleCopySchedule,
    // Loads
    loadSearch, setLoadSearch, deferredLoadSearch, debouncedLoadSearch, loadLimit, setLoadLimit,
    loadPage, setLoadPage, loadTotal, loadPages,
    loadSort, setLoadSort, loadStageFilters, setLoadStageFilters,
    editingLoadId, setEditingLoadId,
    activeLoadId, setActiveLoadId,
    selectedLoad, setSelectedLoad,
    drawerDraft, setDrawerDraft,
    loadHistory, setLoadHistory,
    showAssignmentHistory, setShowAssignmentHistory,
    showDriversTable, setShowDriversTable,
    showTrucksTable, setShowTrucksTable,
    showTrailersTable, setShowTrailersTable,
    loadNotes, setLoadNotes, newLoadNote, setNewLoadNote,
    editingNoteId, setEditingNoteId,
    editingNoteMessage, setEditingNoteMessage,
    relayDraft, setRelayDraft,
    newLoad, setNewLoad,
    isCalculatingMiles, setIsCalculatingMiles,
    newLoadTrailerSuggestions, setNewLoadTrailerSuggestions,
    newLoadSuggestionsLoading, setNewLoadSuggestionsLoading,
    drawerTrailerSuggestions, setDrawerTrailerSuggestions,
    drawerSuggestionsLoading, setDrawerSuggestionsLoading,
    // Fleet
    newTruck, setNewTruck, newTrailer, setNewTrailer,
    newDriver, setNewDriver,
    editingFleetItem, setEditingFleetItem,
    fleetEditDraft, setFleetEditDraft,
    // Maintenance
    newMaintenance, setNewMaintenance,
    editingMaintenanceId, setEditingMaintenanceId,
    maintenanceSearch, setMaintenanceSearch,
    vendorsList, setVendorsList, vendorSearch, setVendorSearch,
    newReminder, setNewReminder,
    showMaintenanceModal, setShowMaintenanceModal,
    showReminderModal, setShowReminderModal,
    // Invoices
    editingInvoiceId, setEditingInvoiceId,
    newInvoice, setNewInvoice,
    invoiceSearch, setInvoiceSearch, deferredInvoiceSearch, debouncedInvoiceSearch,
    invoiceStatusFilter, setInvoiceStatusFilter,
    invoiceLimit, setInvoiceLimit,
    invoicePage, setInvoicePage,
    invoiceTotal,
    invoicePages,
    showInvoiceModal, setShowInvoiceModal,
    showArDashboard, setShowArDashboard,
    arSummary, setArSummary,
    // Customers
    newCustomer, setNewCustomer,
    editingCustomerId, setEditingCustomerId,
    showCustomerModal, setShowCustomerModal,
    customerSearch, setCustomerSearch,
    // Expenses
    newExpense, setNewExpense,
    editingExpenseId, setEditingExpenseId,
    showExpenseModal, setShowExpenseModal,
    expenseSearch, setExpenseSearch,
    // Users
    usersList, setUsersList, roleMeta, setRoleMeta,
    userForm, setUserForm, editingUserId, setEditingUserId,
    rolePermissionDrafts, setRolePermissionDrafts,
    usersLoading, setUsersLoading,
    // Reports
    reportDraft, setReportDraft,
    reportLoading, setReportLoading,
    reportPreviewLoading, setReportPreviewLoading,
    reportPreview, setReportPreview,
    truckProfitabilityData, setTruckProfitabilityData,
    profitabilityMonth, setProfitabilityMonth,
    // Extraction
    emailText, setEmailText, extracted, setExtracted,
    extractionDraft, setExtractionDraft,
    updatingStageLoadId, isSavingDetails, isSavingInvoice,
    // General
    error, setError, refreshing, setRefreshing,
    showLoadFormModal, setShowLoadFormModal,
    // Permissions
    hasPermission, availableTabs, isAdmin, isPlatformAdmin,
    canManageLoads, canDeleteLoads,
    canManageFleet, canDeleteFleet,
    canManageMaintenance, canDeleteMaintenance,
    canManageInvoices, canDeleteInvoices,
    canManageUsers,
    // Memoized values
    filteredMaintenance, filteredInvoices, filteredCustomers, filteredExpenses,
    sortedLoads, visibleLoads, deferredSearchPending,
    loadStagePresets, invoiceLimitOptions,
    // Computed values
    getFleetCounts, getFleetEffectiveStatus,
    getCurrentDriverAssignment, renderStatusBadge,
    // Functions
    login, logout, registerSubmit, fetchRegistrations, updateRegistrationStatus, fetchCurrentUser,
    resetUserForm, loadUserManagementData,
    fetchDashboardData,
    handleDashboardWindowChange, handleDashboardDateChange,
    refreshLoadTableData, loadTabSpecificData,
    loadData, refreshPortalData, refreshInvoicesData,
    fetchLoadHistory, fetchLoadNotes, refreshSingleLoad, fetchLoadWorkspace,
    openLoadDrawer, openDashboardLoadDetails,
    closeLoadDrawer, makeLoadDraft,
    buildLocalDriverTrailerSuggestions, fetchDriverTrailerSuggestions,
    handleNewLoadDriverChange, handleDrawerDriverChange,
    handleCalculateNewLoadMiles, handleCalculateDrawerMiles,
    autoCalculateNewLoadMiles, autoCalculateDrawerMiles,
    createLoad, resetNewLoad, startEditLoad,
    saveDrawerAssignment, saveDrawerStage, saveDrawerDetails,
    updateDashboardLoadStage, handleDrawerStageChange,
    deleteLoad, deleteFleetItem,
    createTruck, createTrailer, createDriver,
    openFleetEdit, saveFleetEdit,
    resetMaintenanceForm, editMaintenanceRecord,
    createMaintenanceRecord, deleteMaintenanceRecord,
    resetInvoiceForm, editInvoiceRecord,
    saveInvoice, deleteInvoice,
    downloadInvoicePdf, downloadLoadPreviewPdf,
    resetCustomerForm, editCustomerRecord,
    saveCustomer, deleteCustomer, mergeCustomers, downloadSoaPdf,
    resetExpenseForm, editExpenseRecord,
    saveExpenseRecord, deleteExpense,
    createReminder, completeReminder, deleteReminder,
    addLoadNote, saveLoadNoteEdit, deleteLoadNote,
    handleRelayHandoff, handleTrailerSwitch,
    copyDriverInfo, getDriverDefaultTruckId,
    saveUser, editUser, saveRolePermissions,
    openCreateLoadForm,
    fetchReportPreview, generateReport, buildLoadPayload,
    fetchEgressStats, handleClearEgressStats,
    displayedLoadNotes, assignmentHistoryEntries, stageHistoryEntries,
    assignmentHistoryCount, stageHistoryCount, activeLoadInvoice, activeLoadTrips,
    // Add loadFormModal for extraction page
    pdfRelayDraft, setPdfRelayDraft,
    // Fleet Page Drafts
    driverDefaultTruckDrafts, setDriverDefaultTruckDrafts,
    trailerYearDrafts, setTrailerYearDrafts,
    // Trips
    tripsList, setTripsList, showSplitModal, setShowSplitModal,
    editingLegItem, setEditingLegItem, tripsLoading, setTripsLoading,
    tripSearch, setTripSearch, debouncedTripSearch, tripLimit, setTripLimit,
    tripPage, setTripPage, tripTotal, setTripTotal, tripPages, setTripPages,
    tripSort, setTripSort, tripStatusFilter, setTripStatusFilter,
    tripDriverFilter, setTripDriverFilter, tripTruckFilter, setTripTruckFilter,
    tripCustomerFilter, setTripCustomerFilter, tripBrokerFilter, setTripBrokerFilter,
    pendingPayroll, setPendingPayroll, approvedPayroll, setApprovedPayroll, payrollLoading, setPayrollLoading,
    
    fetchTrips, fetchTripDetails, handleCreateTrip, handleDeleteTrip, handleUpdateTrip, handleSplitTrip,
    addTripStop, updateTripStop, deleteTripStop, reorderTripStops,
    addTripEmptyMiles, deleteTripEmptyMiles,
    addTripAccessorial, deleteTripAccessorial,
    addTripDeduction, deleteTripDeduction,
    fetchPendingPayroll, fetchApprovedPayroll, approveDriverPayroll, updatePayrollAdjustments,
    handleRevertToSingleLeg,
    // Pay Statements
    statementsList, setStatementsList, statementsLoading, setStatementsLoading,
    fetchStatements, fetchCompileTrips, createStatement, deleteStatement, updateStatementStatus,
    // Owner-Op Statements
    ownerOpStatementsList, setOwnerOpStatementsList, ownerOpStatementsLoading, setOwnerOpStatementsLoading,
    fetchOwnerOpStatements, fetchCompileOwnerOpLoads, createOwnerOpStatement, updateOwnerOpStatement, deleteOwnerOpStatement, updateOwnerOpStatementStatus,
    // Address Book
    frequentAddresses, saveFrequentAddress, updateFrequentAddress, deleteFrequentAddress
  };

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used within AppProvider");
  return ctx;
}

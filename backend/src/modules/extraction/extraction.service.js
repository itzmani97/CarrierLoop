import fs from "fs/promises";
import os from "os";
import path from "path";
import { createWorker } from "tesseract.js";
import { readDocumentContent } from "../load-documents/load-documents.service.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../config/env.js";

function findPattern(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

function compactWhitespace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildStopLabelPattern(labelPattern) {
  return `(?:${labelPattern})\\b(?:\\s*#?\\s*\\d+)?`;
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (value != null && String(value).trim() !== "") return value;
  }
  return null;
}

function normalizeLoadId(value) {
  const candidate = String(value || "").trim();
  if (!candidate) return null;
  if (!/[0-9]/.test(candidate)) return null;
  return candidate;
}

function parseMoney(value) {
  if (!value) return null;
  const matched = String(value).match(/\d[\d,]*(?:\.\d{2})?/);
  const numeric = matched ? matched[0].replace(/,/g, "") : "";
  if (!numeric) return null;
  const parsed = Number(numeric);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractRateValue(text) {
  if (!text) return null;
  const amountWithCurrency = text.match(/(?:C\$|US\$|\$)\s*\d[\d,]*(?:\.\d{2})?\s*(?:USD|CAD)?/i)?.[0]
    || text.match(/\d[\d,]*(?:\.\d{2})?\s*(?:USD|CAD)/i)?.[0]
    || text.match(/(?:C\$|US\$|\$)\s*\d[\d,]*(?:\.\d{2})?/i)?.[0];
  return parseMoney(amountWithCurrency || text);
}

function parseMiles(value) {
  if (!value) return null;
  const numeric = value.replace(/[^0-9.]/g, "");
  if (!numeric) return null;
  const parsed = Number(numeric);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDateText(value) {
  if (!value) return null;
  const raw = compactWhitespace(String(value).replace(/\bat\b/gi, " "));
  const matchedDate = firstNonEmpty(
    raw.match(/\b\d{4}-\d{2}-\d{2}\b(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?|\s+\d{1,2}\s*(?:AM|PM))?/i)?.[0],
    raw.match(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?|\s+\d{1,2}\s*(?:AM|PM))?/i)?.[0]
  );
  const normalized = compactWhitespace(matchedDate || raw);

  // If the string already has explicit timezone offset, parse directly
  if (/[Z+-]\d{2}(?::?\d{2})?$/i.test(normalized)) {
    const parsed = new Date(normalized);
    if (!isNaN(parsed.getTime())) return parsed.toISOString();
  }

  // Parse components to force parser to run in America/Toronto
  let year, month, day, hour = 0, minute = 0;

  // Try YYYY-MM-DD
  let match = normalized.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{2}))?/);
  if (match) {
    year = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    day = parseInt(match[3], 10);
    if (match[4]) hour = parseInt(match[4], 10);
    if (match[5]) minute = parseInt(match[5], 10);
  } else {
    // Try MM/DD/YYYY
    match = normalized.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[\sT]+(\d{1,2}):(\d{2}))?/);
    if (match) {
      month = parseInt(match[1], 10);
      day = parseInt(match[2], 10);
      const yr = match[3];
      year = yr.length === 2 ? 2000 + parseInt(yr, 10) : parseInt(yr, 10);
      if (match[4]) hour = parseInt(match[4], 10);
      if (match[5]) minute = parseInt(match[5], 10);
    }
  }

  // Handle AM/PM
  if (match && /\b(am|pm)\b/i.test(normalized)) {
    const isPm = /pm/i.test(normalized);
    if (isPm && hour < 12) hour += 12;
    if (!isPm && hour === 12) hour = 0;
  }

  if (year && month && day) {
    try {
      const utcDate = new Date(Date.UTC(year, month - 1, day, hour, minute));
      const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Toronto",
        year: "numeric", month: "numeric", day: "numeric",
        hour: "numeric", minute: "numeric", second: "numeric",
        hour12: false
      });
      const formattedStr = formatter.format(utcDate);
      const parts = formattedStr.match(/(\d+)\/(\d+)\/(\d+),\s+(\d+):(\d+):(\d+)/);
      if (parts) {
        const etYear = parseInt(parts[3], 10);
        const etMonth = parseInt(parts[1], 10);
        const etDay = parseInt(parts[2], 10);
        const etHour = parseInt(parts[4], 10);
        const etMinute = parseInt(parts[5], 10);

        const etTime = Date.UTC(etYear, etMonth - 1, etDay, etHour, etMinute);
        const diffMs = utcDate.getTime() - etTime;

        const correctedDate = new Date(utcDate.getTime() + diffMs);
        return correctedDate.toISOString();
      }
    } catch (e) {
      // Ignore conversion issues and fallback
    }
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function parseDateAndTime(dateText, timeText) {
  if (!dateText && !timeText) return null;
  const normalizedDate = firstNonEmpty(
    String(dateText || "").match(/\b\d{4}-\d{2}-\d{2}\b/i)?.[0],
    String(dateText || "").match(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/i)?.[0],
    dateText
  );
  const normalizedTime = firstNonEmpty(
    String(timeText || "").match(/\b\d{1,2}:\d{2}(?::\d{2})?\b(?:\s*(?:AM|PM))?/i)?.[0],
    String(timeText || "").match(/\b\d{1,2}\s*(?:AM|PM)\b/i)?.[0],
    timeText
  );
  return parseDateText([normalizedDate, normalizedTime].filter(Boolean).join(" "));
}

function titleCaseWord(value) {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function companyNameFromEmail(email) {
  const domain = String(email || "").toLowerCase().split("@")[1] || "";
  const root = domain.split(".")[0] || "";
  if (!root) return null;
  if (["gmail", "yahoo", "hotmail", "outlook", "icloud"].includes(root)) return null;

  const overrides = {
    flinkfreight: "Flinkfreight",
    chrobinson: "C.H. Robinson",
    firststarllc: "First Star Logistics",
    livingstonintl: "Livingston International",
    willsonintl: "Willson International"
  };

  if (overrides[root]) return overrides[root];

  return root
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .map(titleCaseWord)
    .join(" ") || null;
}

function parseTimeRange(value) {
  const match = compactWhitespace(value).match(
    /(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)\s*(?:to|-|–|—)\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/i
  );
  if (!match) return null;
  return {
    startTime: match[1].trim(),
    endTime: match[2].trim()
  };
}

function parseInlineDateRange(value) {
  const normalized = compactWhitespace(value);

  const sameDateRange = normalized.match(
    /(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\s+(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\s*(?:to|-|–|—)\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM))/i
  );
  if (sameDateRange) {
    return {
      start: parseDateAndTime(sameDateRange[1], sameDateRange[2]),
      end: parseDateAndTime(sameDateRange[1], sameDateRange[3])
    };
  }

  const fullRange = normalized.match(
    /(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s+\d{1,2}(?::\d{2})?\s*(?:AM|PM))\s*(?:to|-|–|—)\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s+\d{1,2}(?::\d{2})?\s*(?:AM|PM))/i
  );
  if (fullRange) {
    return {
      start: parseDateText(fullRange[1]),
      end: parseDateText(fullRange[2])
    };
  }

  const singleDateTime = normalized.match(
    /(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s+\d{1,2}(?::\d{2})?\s*(?:AM|PM))/i
  );
  if (singleDateTime) {
    return {
      start: parseDateText(singleDateTime[1]),
      end: null
    };
  }

  return null;
}

function cleanLocation(value) {
  if (!value) return null;
  const cleaned = compactWhitespace(
    value
      .replace(/^(?:stop|pickup|delivery|shipper|consignee|origin|destination)\s*#?\s*\d+\s*/i, "")
      .replace(/\s+(?:on|at)\s+(?=\d{1,2}[/-]\d{1,2}[/-]\d{2,4}).*$/g, "")
      .replace(/\b(?:date|time|window|purchase order|po#?|appointment|appt)\b.*$/i, "")
      .replace(/\s+\d{1,2}[/-]\d{1,2}[/-]\d{2,4}.*$/i, "")
      .replace(/\s+(?:from|to)\s+\d{1,2}:\d{2}\s*(?:AM|PM).*$/i, "")
      .replace(/[,:;\-\s]+$/g, "")
  );
  if (!cleaned) return null;
  if (/^(?:by|yes|no|open|closed?)$/i.test(cleaned)) return null;

  const commaParts = cleaned.split(",").map((part) => compactWhitespace(part)).filter(Boolean);
  if (commaParts.length >= 2) {
    const statePart = commaParts[commaParts.length - 1].match(/[A-Z]{2}/i)?.[0];
    const cityPart = commaParts[commaParts.length - 2];
    if (cityPart && statePart) return `${cityPart}, ${statePart.toUpperCase()}`;
  }

  const cityStateMatches = Array.from(cleaned.matchAll(/([A-Za-z.' -]+,\s*[A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?/g));
  if (cityStateMatches.length > 0) {
    return compactWhitespace(cityStateMatches[cityStateMatches.length - 1][1]);
  }

  return cleaned;
}

function extractStopLine(text, labelPattern) {
  const stopLabel = buildStopLabelPattern(labelPattern);
  return findPattern(text, [
    new RegExp(`^${stopLabel}(?:\\s+(?:city|location|address))?\\s*[:\\-]\\s*([^\\n]+)$`, "im"),
    new RegExp(`^${stopLabel}(?:\\s+(?:city|location|address))?\\s+(?!date\b|time\b|window\b|appointment\b|appt\b|purchase\b)([^\\n]+)$`, "im")
  ]);
}

function parseLocationByPatterns(text, patterns) {
  return cleanLocation(findPattern(text, patterns));
}

function extractSection(text, startPattern, endPattern) {
  const match = text.match(new RegExp(`${startPattern}([\\s\\S]*?)(?=${endPattern}|$)`, "i"));
  return match ? match[0] : "";
}

function parseStopFromSection(sectionText) {
  if (!sectionText) return { location: null, start: null, end: null };

  const sectionLines = sectionText
    .split("\n")
    .map((line) => compactWhitespace(line))
    .filter(Boolean);

  const lineLocation = sectionLines
    .map((line) => cleanLocation(line))
    .find((line) => /,\s*(?:[A-Z]{2}|Ontario|Pennsylvania)\b/i.test(line || ""));

  const location = firstNonEmpty(
    lineLocation,
    cleanLocation(findPattern(sectionText, [
      /\n([A-Za-z0-9.'#&/() -]+,\s*[A-Z]{2}(?:,?\s*[A-Z0-9 -]+)?)/i,
      /\n([A-Za-z0-9.'#&/() -]+,\s*Ontario\.?)/i,
      /\n([A-Za-z0-9.'#&/() -]+,\s*Pennsylvania\.?)/i
    ])),
    cleanLocation(findPattern(sectionText, [
      /\n([A-Za-z0-9.'#&/() -]+\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*,\s*[A-Z]{2})/i
    ]))
  );

  const dateRaw = findPattern(sectionText, [
    /date\s*:\s*([^\n]+)/i,
    /ship date\s*:\s*([^\n]+)/i
  ]);
  const timeRaw = findPattern(sectionText, [
    /time\s*:\s*([^\n]+)/i
  ]);
  const openRaw = findPattern(sectionText, [
    /pick\s*up\s*open\s*([^\n]+)/i,
    /delivery\s*open\s*([^\n]+)/i,
    /scheduled\s+pick\s+up[\s\S]{0,120}?pick\s*up\s*open\s*([^\n]+)/i,
    /scheduled\s+delivery[\s\S]{0,120}?delivery\s*open\s*([^\n]+)/i
  ]);
  const closeRaw = findPattern(sectionText, [
    /pick\s*up\s*close\s*([^\n]+)/i,
    /delivery\s*close\s*([^\n]+)/i
  ]);

  return {
    location,
    start: parseDateText(openRaw) || parseDateAndTime(dateRaw, timeRaw) || parseDateText(dateRaw),
    end: parseDateText(closeRaw)
  };
}

function extractHeaderBroker(text) {
  const lines = text
    .split("\n")
    .map((line) => compactWhitespace(line))
    .filter(Boolean)
    .slice(0, 20);

  const candidates = lines.filter((line) => {
    if (/carrier rate and load confirmation|contract addendum/i.test(line)) return false;
    return /(logistics|freight|robinson|commodities|intl|international|delivers|brokerage|transport)/i.test(line);
  });

  const candidate = candidates[0];
  if (!candidate) return null;
  return candidate
    .replace(/^rate confirmation agreement for\s*/i, "")
    .replace(/^carrier rate and load confirmation\s*/i, "")
    .replace(/[,:;\-\s]+$/g, "");
}

function parseNumberedStopBlocks(text) {
  const shipperSection = extractSection(text, "(?:^|\\n)#1\\s+Shipper\\b", "(?:^|\\n)#2\\s+Consignee");
  const consigneeSection = extractSection(text, "(?:^|\\n)#2\\s+Consignee(?:/Final Destination)?\\b", "(?:^|\\n)(?:Additional Information|Amount to invoice|Dispatcher)");
  if (!shipperSection && !consigneeSection) return null;

  return {
    pickup_city: cleanLocation(findPattern(shipperSection, [/City\/St\/Zip\s*:\s*([^\n]+)/i])),
    pickup_datetime: parseInlineDateRange(findPattern(shipperSection, [/^#1\s+Shipper[^\n]*?((?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),[^\n]+)/im]))?.start,
    pickup_window_end: parseInlineDateRange(findPattern(shipperSection, [/^#1\s+Shipper[^\n]*?((?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),[^\n]+)/im]))?.end,
    delivery_city: cleanLocation(findPattern(consigneeSection, [/City\/St\/Zip\s*:\s*([^\n]+)/i])),
    delivery_datetime: parseInlineDateRange(findPattern(consigneeSection, [/^#2\s+Consignee[^\n]*?((?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),[^\n]+)/im]))?.start,
    delivery_window_end: parseInlineDateRange(findPattern(consigneeSection, [/^#2\s+Consignee[^\n]*?((?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),[^\n]+)/im]))?.end,
    rate: extractRateValue(findPattern(text, [/Amount to invoice[^\n]*:\s*([^\n]+)/i])),
    miles: parseMiles(findPattern(text, [/Miles\s*:\s*([^\n]+)/i]))
  };
}

function parseMcleodStops(text) {
  const pickupSection = extractSection(text, "(?:^|\\n)PUT\s+Name:", "(?:^|\\n)S0?2\s+Name:");
  const deliverySection = extractSection(text, "(?:^|\\n)S0?2\s+Name:", "(?:^|\\n)(?:Payment|Carrier Instructions|MPOWERED)");
  if (!pickupSection && !deliverySection) return null;

  const pickupDateLine = findPattern(pickupSection, [/Date\s*:\s*([^\n]+)/i]);
  const deliveryDateLine = findPattern(deliverySection, [/Date\s*:\s*([^\n]+)/i]);
  const pickupRange = compactWhitespace(pickupDateLine || "").match(/(\d{2}\/\d{2}\/\d{4}\s+\d{4}).*?(\d{2}\/\d{2}\/\d{4}\s+\d{4})/);
  const deliveryRange = compactWhitespace(deliveryDateLine || "").match(/(\d{2}\/\d{2}\/\d{4}\s+\d{4}).*?(\d{2}\/\d{2}\/\d{4}\s+\d{4})/);

  return {
    pickup_city: cleanLocation(findPattern(pickupSection, [/\n([A-Z][A-Z .'-]+\s+[A-Z]{2}\s+[A-Z0-9]{3,})\b/i, /\n([A-Za-z .'-]+\s+[A-Z]{2}\s+[A-Z0-9]{3,})\b/i])),
    pickup_datetime: parseDateText(pickupRange?.[1] || pickupDateLine),
    pickup_window_end: parseDateText(pickupRange?.[2]),
    delivery_city: cleanLocation(findPattern(deliverySection, [/\n([A-Z][A-Z .'-]+\s+[A-Z]{2}\s+[A-Z0-9]{3,})\b/i, /\n([A-Za-z .'-]+\s+[A-Z]{2}\s+[A-Z0-9]{3,})\b/i])),
    delivery_datetime: parseDateText(deliveryRange?.[1] || deliveryDateLine),
    delivery_window_end: parseDateText(deliveryRange?.[2]),
    rate: extractRateValue(findPattern(text, [/Payment\s+Carrier Freight Pay\s*:\s*([^\n]+)/i, /Total Carrier Pay\s*:\s*([^\n]+)/i])),
    miles: parseMiles(findPattern(text, [/Miles\s*:\s*([^\n]+)/i]))
  };
}

function parseJourneyStops(text) {
  const pickupSection = extractSection(text, "(?:^|\\n)Shipper Pickup \(Stop 1\)", "(?:^|\\n)Consignee Delivery \(Stop 2\)");
  const deliverySection = extractSection(text, "(?:^|\\n)Consignee Delivery \(Stop 2\)", "(?:^|\\n)(?:Shipment Information|Carrier )");
  if (!pickupSection && !deliverySection) return null;

  return {
    pickup_city: cleanLocation(findPattern(pickupSection, [/\n([A-Za-z .'-]+\s+[A-Z]{2}\s+(?:US|CA)\s+[A-Z0-9]{4,})/i])),
    pickup_datetime: parseDateAndTime(findPattern(pickupSection, [/Expected Date\s*:\s*([^\n]+)/i]), findPattern(pickupSection, [/Appointment Time\s*:\s*([^\n]+)/i])),
    delivery_city: cleanLocation(findPattern(deliverySection, [/\n([A-Za-z .'-]+\s+[A-Z]{2}\s+(?:US|CA)\s+[A-Z0-9]{4,})/i])),
    delivery_datetime: parseDateAndTime(findPattern(deliverySection, [/Expected Date\s*:\s*([^\n]+)/i]), findPattern(deliverySection, [/Appointment Time\s*:\s*([^\n]+)/i]))
  };
}

function parseOakroad(text) {
  if (!/Oakroad Logistics/i.test(text)) return null;
  return {
    broker_name: "Oakroad Logistics",
    load_id: normalizeLoadId(findPattern(text, [/LOAD CONFIRMATION\s*:\s*([A-Za-z0-9/_\-]+)/i])),
    pickup_city: cleanLocation(findPattern(text, [/Instructions:\s*([^\n]+,\s*[A-Z]{2}\s+[A-Z0-9]+)/i, /Ship Ref #:[^\n]*\n\s*Instructions:\s*([^\n]+)/i])),
    pickup_datetime: parseDateText(findPattern(text, [/Pickup Date\s*:\s*([^\n]+)/i])),
    delivery_datetime: parseDateText(findPattern(text, [/Delivery Date\s*:\s*([^\n]+)/i])),
    delivery_city: cleanLocation(findPattern(text, [/Consignee Ref #:[^\n]*\n\s*([A-Za-z .'-]+,\s*[A-Z]{2}\s+[A-Z0-9]+)/i, /\n\s*([A-Za-z .'-]+,\s*[A-Z]{2}\s+[A-Z0-9]+)/i])),
    rate: extractRateValue(findPattern(text, [/CAD Total[^(\n)]*\$([\d,]+(?:\.\d{2})?)/i, /Brokered Carrier Expense[^(\n)]*\$([\d,]+(?:\.\d{2})?)/i])),
    currency: /CAD Total/i.test(text) ? "CAD" : null
  };
}

function sanitizeCity(value) {
  const city = cleanLocation(value);
  if (!city) return null;
  if (/\b(?:name|instructions|pickup|delivery|scheduled|fcfs|arrive between|driver work)\b/i.test(city)) return null;
  if (/\d{1,2}[/-]\d{1,2}|\d{3,4}\s*(?:AM|PM)?/i.test(city)) return null;
  return city;
}

function sanitizeBrokerName(value) {
  const broker = compactWhitespace(value);
  if (!broker) return null;
  if (/\bif pickup or delivery times are missed\b/i.test(broker)) return null;
  if (/^(receiver|shipper|consignee|carrier|address|date|time|rate|miles|total|pay)\b/i.test(broker)) return null;
  if (broker.length > 50 || broker.includes(",")) return null;
  return broker;
}

function sanitizeMiles(value, text) {
  const miles = value == null ? null : Number(value);
  if (!Number.isFinite(miles)) return null;
  if (miles <= 60 && /53'\s*van/i.test(text) && !/load miles\s*:\s*\d|miles\s*:\s*\d{2,}/i.test(text)) return null;
  return miles;
}

function findCityStateZip(sectionText) {
  if (!sectionText) return null;
  const lines = sectionText.split("\n").map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    const zipMatch = line.match(/\b([A-Za-z\t .'-]+)\s+([A-Z]{2})\s+(\d{5}|[A-Z]\d[A-Z]\s?\d[A-Z]\d)\b/i);
    if (zipMatch) {
      const city = zipMatch[1].trim();
      if (!/construction|ltd|inc|llc|corp|logistics|transport|freight|co\b/i.test(city)) {
        return `${city}, ${zipMatch[2].trim().toUpperCase()}`;
      }
    }
    const commaMatch = line.match(/\b([A-Za-z\t .'-]+),\s*([A-Z]{2})\b/i);
    if (commaMatch) {
      const city = commaMatch[1].trim();
      if (!/construction|ltd|inc|llc|corp|logistics|transport|freight|co\b/i.test(city)) {
        return `${city}, ${commaMatch[2].trim().toUpperCase()}`;
      }
    }
  }
  return null;
}

async function parseWithGemini(text) {
  if (!env.geminiApiKey) {
    console.log("[GEMINI] API key not configured, skipping AI extraction.");
    return null;
  }

  const candidateModels = [
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-1.5-flash",
    "gemini-3.5-flash-lite"
  ];

  const genAI = new GoogleGenerativeAI(env.geminiApiKey);

  for (const modelName of candidateModels) {
    try {
      console.log(`[GEMINI] Attempting extraction using model: ${modelName}`);
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              load_id: { type: "STRING", description: "The broker order confirmation number or PO number" },
              pu_number: { type: "STRING", description: "Pickup number / PU# if available" },
              pickup_location_name: { type: "STRING", description: "Shipper facility company/location name" },
              pickup_street_address: { type: "STRING", description: "Shipper street address (excluding city/state)" },
              pickup_city: { type: "STRING", description: "Pickup city and state/province (e.g. Chicago, IL)" },
              pickup_datetime: { type: "STRING", description: "Pickup start date and time in ISO 8601 format (YYYY-MM-DDTHH:MM)" },
              pickup_window_end: { type: "STRING", description: "Pickup end date and time in ISO 8601 format if a window exists" },
              pars_paps: { type: "STRING", description: "Pickup reference number or pickup ref/PO if available" },
              pickup_note: { type: "STRING", description: "Any specific notes, instructions or requirements for pickup" },
              delivery_location_name: { type: "STRING", description: "Receiver facility company/location name" },
              delivery_street_address: { type: "STRING", description: "Receiver street address (excluding city/state)" },
              delivery_city: { type: "STRING", description: "Delivery city and state/province (e.g. Toronto, ON)" },
              delivery_datetime: { type: "STRING", description: "Delivery start date and time in ISO 8601 format (YYYY-MM-DDTHH:MM)" },
              delivery_window_end: { type: "STRING", description: "Delivery end date and time in ISO 8601 format if a window exists" },
              customs_broker: { type: "STRING", description: "Delivery reference number or delivery customs/PO if available" },
              delivery_note: { type: "STRING", description: "Any specific notes, instructions or requirements for delivery" },
              rate: { type: "NUMBER", description: "Total carrier freight pay amount" },
              currency: { type: "STRING", enum: ["USD", "CAD"], description: "Currency of the rate" },
              miles: { type: "NUMBER", description: "Total load distance miles" },
              broker_name: { type: "STRING", description: "Name of the broker company" }
            },
            required: ["pickup_city", "delivery_city"]
          }
        }
      });

      const prompt = `You are a logistics extraction specialist. Parse the following rate confirmation text and extract the details according to the schema.
Ensure dates and times are mapped accurately to ISO-8601 local format (YYYY-MM-DDTHH:MM) if hours/minutes are present.
Text:
${text}`;

      const result = await model.generateContent(prompt);
      const responseText = result.response.text();
      if (!responseText) continue;

      const data = JSON.parse(responseText);
      console.log(`[GEMINI] Successful extraction using model: ${modelName}`);
      return {
        load_id: data.load_id || null,
        pu_number: data.pu_number || null,
        pickup_location_name: data.pickup_location_name || null,
        pickup_street_address: data.pickup_street_address || null,
        pickup_city: data.pickup_city || null,
        pickup_datetime: parseDateText(data.pickup_datetime),
        pickup_window_end: parseDateText(data.pickup_window_end),
        pars_paps: data.pars_paps || null,
        pickup_note: data.pickup_note || null,
        delivery_location_name: data.delivery_location_name || null,
        delivery_street_address: data.delivery_street_address || null,
        delivery_city: data.delivery_city || null,
        delivery_datetime: parseDateText(data.delivery_datetime),
        delivery_window_end: parseDateText(data.delivery_window_end),
        customs_broker: data.customs_broker || null,
        delivery_note: data.delivery_note || null,
        rate: data.rate || null,
        currency: data.currency || "USD",
        miles: data.miles || null,
        broker_name: data.broker_name || null
      };
    } catch (error) {
      console.warn(`[GEMINI] Model ${modelName} failed or not found:`, error.message);
      continue;
    }
  }

  console.error("[GEMINI] All model candidates failed to extract content.");
  return null;
}

function parseGeneralFallback(text) {
  // 1. Find all City, State matches
  const cityStateRegex = /\b([A-Za-z\t .'-]+),\s*([A-Z]{2})\b/g;
  const cities = [];
  let match;
  while ((match = cityStateRegex.exec(text)) !== null) {
    const city = match[1].trim();
    const state = match[2].trim().toUpperCase();
    if (!/^(suite|street|po|box|ref|date|time|rate|total|pay|miles|phone|fax|email|attention|contact|carrier|broker|shipper|consignee|construction|ltd|inc|llc|corp|logistics|transport|freight|co)$/i.test(city)) {
      cities.push(`${city}, ${state}`);
    }
  }

  // 2. Find all Date matches
  const dateRegex = /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b(?:\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?))?/gi;
  const dates = [];
  while ((match = dateRegex.exec(text)) !== null) {
    const rawDate = match[0];
    const parsed = parseDateText(rawDate);
    if (parsed) {
      dates.push(parsed);
    }
  }

  // 3. Find Rate
  const rateRegex = /(?:\$|CAD|USD)\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)\b|\b(\d{3,4}\.\d{2})\s*(?:USD|CAD)?\b/gi;
  let rate = null;
  let maxRate = 0;
  while ((match = rateRegex.exec(text)) !== null) {
    const valStr = match[1] || match[2];
    const val = parseMoney(valStr);
    if (val && val > maxRate && val < 20000) {
      maxRate = val;
    }
  }
  if (maxRate > 0) rate = maxRate;

  // 4. Find Miles
  const milesMatch = text.match(/miles?\s*[:\-]?\s*(\d+)/i) 
    || text.match(/loaded\s*miles?\s*[:\-]?\s*(\d+)/i)
    || text.match(/\b(\d+)\s+miles\b/i);
  const miles = milesMatch ? parseMiles(milesMatch[1]) : null;

  // 5. Find Load ID / PO
  const loadIdMatch = text.match(/(?:load|po|ref|confirmation|order)\s*(?:#|num|number)?\s*[:\-]?\s*([A-Z0-9-]{0,10}\d[A-Z0-9-]{0,10})\b/i);
  const loadId = loadIdMatch ? normalizeLoadId(loadIdMatch[1]) : null;

  return {
    load_id: loadId,
    pickup_city: cities[0] || null,
    pickup_datetime: dates[0] || null,
    pickup_window_end: null,
    delivery_city: cities[1] || cities[cities.length - 1] || null,
    delivery_datetime: dates[1] || null,
    delivery_window_end: null,
    rate,
    currency: /CAD/i.test(text) ? "CAD" : "USD",
    miles
  };
}

function parseTql(text) {
  if (!/TQL|Total\s+Quality\s+Logistics/i.test(text)) return null;

  const loadId = normalizeLoadId(findPattern(text, [
    /TQL\s+(?:RATE\s+CONFIRMATION\s+FOR\s+)?PO#\s*(\d+)/i,
    /TQL\s+PO#\s*(\d+)/i,
    /PO#\s*(\d+)/i
  ]));

  const rateText = findPattern(text, [
    /Total\s*:\s*([^\n]+)/i,
    /Total\s*(?:\$)?([\d,]+(?:\.\d{2})?)/i,
    /Total\s+Rate[^\n]*?(\d[\d,]*\.\d{2})/i,
    /(\d[\d,]*\.\d{2})\s+USD/i,
    /Rate\s+Total\s*([^\n]+)/i
  ]);
  const rate = extractRateValue(rateText);

  const pickupSection = extractSection(text, "(?:PICKUPS|Pick-up Location)", "(?:DROPS|Delivery Location)");
  const deliverySection = extractSection(text, "(?:DROPS|Delivery Location)", "(?:CARRIER RESPONSIBLE FOR|Note to Carrier|QUICK PAY|SUBMIT FREIGHT BILL TO|Directions|Additional Terms)");

  const puCity = findCityStateZip(pickupSection);
  const delCity = findCityStateZip(deliverySection);

  const puDate = findPattern(pickupSection, [/(\d{1,2}\/\d{1,2}\/\d{2,4})/]);
  const puTime = findPattern(pickupSection, [/(?:Appt|at)?\s*(\d{1,2}:\d{2}\s*(?:to|-)\s*\d{1,2}:\d{2})/i]);

  const delDate = findPattern(deliverySection, [/(\d{1,2}\/\d{1,2}\/\d{2,4})/]);
  const delTime = findPattern(deliverySection, [/(?:Appt|at)?\s*(\d{1,2}:\d{2}\s*(?:to|-)\s*\d{1,2}:\d{2})/i]);

  const puTimeParsed = puTime ? parseTimeRange(puTime) : null;
  const delTimeParsed = delTime ? parseTimeRange(delTime) : null;

  const pickup_datetime = puDate ? (puTimeParsed ? parseDateAndTime(puDate, puTimeParsed.startTime) : parseDateText(puDate)) : null;
  const pickup_window_end = puDate && puTimeParsed ? parseDateAndTime(puDate, puTimeParsed.endTime) : null;

  const delivery_datetime = delDate ? (delTimeParsed ? parseDateAndTime(delDate, delTimeParsed.startTime) : parseDateText(delDate)) : null;
  const delivery_window_end = delDate && delTimeParsed ? parseDateAndTime(delDate, delTimeParsed.endTime) : null;

  const miles = parseMiles(findPattern(text, [
    /Load\s*Miles\s*:\s*([\d,]+(?:\.\d+)?)/i,
    /Miles\s*:\s*([\d,]+(?:\.\d+)?)/i
  ]));

  return {
    broker_name: "Total Quality Logistics",
    load_id: loadId,
    pickup_city: sanitizeCity(puCity),
    pickup_datetime,
    pickup_window_end,
    delivery_city: sanitizeCity(delCity),
    delivery_datetime,
    delivery_window_end,
    rate,
    currency: "USD",
    miles
  };
}

function parseScotlynn(text) {
  if (!/Scotlynn/i.test(text)) return null;

  const loadId = normalizeLoadId(findPattern(text, [
    /Rate\s+Confirmation\s+(\d+)/i,
    /Scotlynn\s+Order\s+number\s+must\s+appear[^\n]*?(\d+)/i,
    /Scotlynn\s+Commodities\s+Inc\s+([69]\d{6})/i
  ]));

  let rateRaw = findPattern(text, [
    /Carrier\s+Freight\s+Pay\s*:\s*([^\n]+)/i,
    /Total\s+Carrier\s+Pay\s*:\s*([^\n]+)/i
  ]);

  let rate = null;
  let currency = "USD";
  if (rateRaw) {
    if (/CAD/i.test(rateRaw) || /C1|C\$/i.test(rateRaw)) {
      currency = "CAD";
    }
    let cleanedRateText = rateRaw;
    if (/C1[\d,]/i.test(cleanedRateText)) {
      cleanedRateText = cleanedRateText.replace(/C1/i, "1");
    }
    cleanedRateText = cleanedRateText.replace(/C\$|\$/i, "").trim();
    rate = parseMoney(cleanedRateText);
  }

  const pickupSection = extractSection(text, "(?:PU\\s*1\\s*Name:|PU\\s*1\\b)", "(?:SO\\s*2\\s*Name:|SO\\s*2\\b)");
  const deliverySection = extractSection(text, "(?:SO\\s*2\\s*Name:|SO\\s*2\\b)", "(?:Comments|Total Carrier Pay|Carrier Freight Pay|Please Sign|SUBMIT FREIGHT BILL TO)");

  const puCity = findCityStateZip(pickupSection);
  const delCity = findCityStateZip(deliverySection);

  const puArriveText = findPattern(pickupSection, [/Arrive\s+Between\s*:\s*([^\n]+)/i]);
  const delArriveText = findPattern(deliverySection, [/Arrive\s+Between\s*:\s*([^\n]+)/i]);

  const parseMcLeodDateTime = (arriveStr) => {
    if (!arriveStr) return null;
    const match = compactWhitespace(arriveStr).match(/(\d{1,2}\/\d{1,2}\/\d{2,4})\s+(\d{4})/);
    if (match) {
      const dateStr = match[1];
      const timeStr = match[2];
      const hh = timeStr.slice(0, 2);
      const mm = timeStr.slice(2, 4);
      return parseDateText(`${dateStr} ${hh}:${mm}`);
    }
    const rangeMatch = compactWhitespace(arriveStr).match(/(\d{1,2}\/\d{1,2}\/\d{2,4})\s+(\d{2}:\d{2})/);
    if (rangeMatch) {
      return parseDateText(`${rangeMatch[1]} ${rangeMatch[2]}`);
    }
    return parseDateText(arriveStr);
  };

  const pickup_datetime = parseMcLeodDateTime(puArriveText);
  const delivery_datetime = parseMcLeodDateTime(delArriveText);

  const miles = parseMiles(findPattern(text, [
    /Miles\s*:\s*([\d,]+(?:\.\d+)?)/i
  ]));

  return {
    broker_name: "Scotlynn Commodities Inc",
    load_id: loadId,
    pickup_city: sanitizeCity(puCity),
    pickup_datetime,
    pickup_window_end: null,
    delivery_city: sanitizeCity(delCity),
    delivery_datetime,
    delivery_window_end: null,
    rate,
    currency,
    miles
  };
}

function parseChRobinson(text) {
  if (!/C\.H\. Robinson/i.test(text)) return null;
  const originMatch = text.match(/Origin\s*:\s*([A-Za-z\s.'-]+,\s*[A-Z]{2})/i);
  const destMatch = text.match(/Destination\s*:\s*([A-Za-z\s.'-]+,\s*[A-Z]{2})/i);
  return {
    broker_name: "C.H. Robinson",
    pickup_city: originMatch ? originMatch[1].trim() : cleanLocation(findPattern(text, [/Origin\s*:\s*([^\n]+)/i])),
    pickup_datetime: parseDateText(findPattern(text, [/Pick\s*Up\s*Open\s*([^\n]+)/i])),
    pickup_window_end: parseDateText(findPattern(text, [/Pick\s*Up\s*Close\s*([^\n]+)/i])),
    delivery_city: destMatch ? destMatch[1].trim() : cleanLocation(findPattern(text, [/Destination\s*:\s*([^\n]+)/i])),
    delivery_datetime: parseDateText(findPattern(text, [/Delivery\s*Open\s*([^\n]+)/i])),
    delivery_window_end: parseDateText(findPattern(text, [/Delivery\s*Close\s*([^\n]+)/i])),
    rate: extractRateValue(firstNonEmpty(
      findPattern(text, [/Line\s*Haul\s*[^\n]*((?:C\$|US\$|\$)\s*\d[\d,]*(?:\.\d{2})?)/i]),
      findPattern(text, [/Total\s*:\s*([^\n]+)/i])
    )),
    miles: parseMiles(findPattern(text, [/Load\s*Miles\s*:\s*([^\n]+)/i])),
    currency: parseCurrency(text, findPattern(text, [/Line\s*Haul\s*[^\n]*((?:C\$|US\$|\$)\s*\d[\d,]*(?:\.\d{2})?)/i]))
  };
}

function parseFirstStar(text) {
  if (!/First Star Logistics/i.test(text)) return null;
  return {
    broker_name: "First Star Logistics",
    load_id: findPattern(text, [/^\s*(\d[\dA-Za-z/_\-]*)\s+RATE\s+CONFIRMATION\b/im]),
    pickup_city: cleanLocation(findPattern(text, [/PICK\s+[^\n]*\n\s*([^\n]+)/i])),
    pickup_datetime: parseDateText(findPattern(text, [/PICK\s+[^\n]*?(\d{2}-\d{2}-\d{2})/i])),
    delivery_city: cleanLocation(findPattern(text, [/DROP\s+[^\n]*\n\s*([^\n]+)/i, /DROP\s+([^\n]+)/i])),
    delivery_datetime: parseDateText(findPattern(text, [/Deliver by\s*(\d{1,4}(?:am|pm))/i])),
    rate: extractRateValue(findPattern(text, [/LINE HAUL\s+([^\n]+)/i, /Total\s+([^\n]+)/i])),
    miles: parseMiles(findPattern(text, [/Miles\s*:\s*([^\n]+)/i]))
  };
}

function parseStopDetails(text, labelPattern) {
  const stopLabel = buildStopLabelPattern(labelPattern);
  const lineValue = extractStopLine(text, labelPattern);
  const inlineRange = parseInlineDateRange(lineValue);

  const dateRaw = findPattern(text, [
    new RegExp(`^${stopLabel}\\s*(?:date|appt|appointment|datetime|day)\\s*[:\\-]\\s*([^\\n]+)$`, "im"),
    new RegExp(`^${stopLabel}\\s*eta\\s*[:\\-]\\s*([^\\n]+)$`, "im")
  ]);
  const timeRaw = findPattern(text, [
    new RegExp(`^${stopLabel}\\s*time\\s*[:\\-]\\s*([^\\n]+)$`, "im")
  ]);
  const endRaw = findPattern(text, [
    new RegExp(`^${stopLabel}\\s*(?:end|to|until)\\s*[:\\-]\\s*([^\\n]+)$`, "im")
  ]);
  const windowRaw = findPattern(text, [
    new RegExp(`^${stopLabel}\\s*window\\s*[:\\-]\\s*([^\\n]+)$`, "im")
  ]);

  let start = inlineRange?.start || parseDateAndTime(dateRaw, timeRaw) || parseDateText(dateRaw);
  let end = inlineRange?.end || parseDateText(endRaw);

  if (dateRaw && windowRaw) {
    const timeRange = parseTimeRange(windowRaw);
    if (timeRange) {
      start = parseDateAndTime(dateRaw, timeRange.startTime) || start;
      end = end || parseDateAndTime(dateRaw, timeRange.endTime);
    }
  }

  return {
    location: cleanLocation(lineValue),
    start,
    end
  };
}

function parseCurrency(text, rateText) {
  const explicit = findPattern(text, [
    /currency\s*[:\-]\s*(USD|CAD)/i,
    /curr(?:ency)?\s*[:\-]\s*(USD|CAD)/i,
    /\b(USD|CAD)\b/i
  ]);
  if (explicit) return explicit.toUpperCase();

  if (/C\$|CAD/i.test(rateText || "") || /C\$/i.test(text)) return "CAD";
  if (/US\$|USD/i.test(rateText || "") || /US\$/i.test(text)) return "USD";
  return null;
}

export async function extractLoadFromEmail(emailText) {
  const text = emailText.replace(/\r/g, "");
  const tql = parseTql(text);
  const scotlynn = parseScotlynn(text);
  const fallback = parseGeneralFallback(text);
  const chr = parseChRobinson(text);
  const firstStar = parseFirstStar(text);
  const numberedStops = parseNumberedStopBlocks(text);
  const mcleodStops = parseMcleodStops(text);
  const journeyStops = parseJourneyStops(text);
  const oakroad = parseOakroad(text);
  const shipperSection = extractSection(text, "(?:^|\\n)(?:Shipper|SHIPPER)#?\\s*1\\b", "(?:^|\\n)(?:Consignee|RECEIVER)#?\\s*1\\b|(?:^|\\n)Page\\s+\\d+\\s+of\\s+\\d+");
  const consigneeSection = extractSection(text, "(?:^|\\n)(?:Consignee|RECEIVER)#?\\s*1\\b", "(?:^|\\n)(?:Consignee Notes:|Receiver Instructions|Page\\s+\\d+\\s+of\\s+\\d+|Rate & Load Confirmation)");
  const shipperBlock = parseStopFromSection(shipperSection);
  const consigneeBlock = parseStopFromSection(consigneeSection);
  const loadId = normalizeLoadId(findPattern(text, [
    /confirmation\s*[-#]\s*#?\s*([A-Za-z0-9/_\-]+)/i,
    /load\s*(?:id|#|number)\s*[:\-]?\s*([A-Za-z0-9/_\-]+)/i,
    /\b(?:ld|ref|trip)\s*(?:id|#|number)?\s*[:#\-]\s*([A-Za-z0-9/_\-]+)/i,
    /^\s*(\d[\dA-Za-z/_\-]*)\s+RATE\s+CONFIRMATION\b/im
  ]));

  const pickup = parseStopDetails(text, "(?:pickup|pu|shipper|origin)");
  const delivery = parseStopDetails(text, "(?:delivery|drop|consignee|destination)");
  const rateText = findPattern(text, [
    /rate\s*[:\-]\s*([^\n]+)/i,
    /pay\s*rate\s*[:\-]\s*([^\n]+)/i,
    /carrier\s*pay\s*[:\-]\s*([^\n]+)/i,
    /all[- ]in\s*[:\-]?\s*([^\n]+)/i,
    /line\s*haul\s*[:\-]\s*([^\n]+)/i,
    /linehaul\s*[:\-]\s*([^\n]+)/i,
    /line\s*haul[\s\S]{0,80}?((?:C\$|US\$|\$)\s*\d[\d,]*(?:\.\d{2})?)/i,
    /total\s*rate\s*[:\-]\s*([^\n]+)/i,
    /agreed\s*amount\s*[:\-]\s*([^\n]+)/i,
    /agreed\s+amount[\s\S]{0,140}?(\$\s*\d{1,3}(?:,\d{3})*(?:\.\d{2})?\s*(?:USD|CAD))/i
  ]);
  const milesText = findPattern(text, [
    /miles?\s*[:\-]\s*([\d,]+(?:\.\d+)?)/i,
    /distance\s*[:\-]\s*([\d,]+(?:\.\d+)?)/i,
    /mileage\s*[:\-]\s*([\d,]+(?:\.\d+)?)/i,
    /total\s*distance\s*[:\-]\s*([\d,]+(?:\.\d+)?)/i,
    /total\s*miles?\s*[:\-]\s*([\d,]+(?:\.\d+)?)/i,
    /loaded\s*miles?\s*[:\-]\s*([\d,]+(?:\.\d+)?)/i
  ]);
  const brokerName = findPattern(text, [
    /\bC\.H\. Robinson\b/i,
    /\bFirst Star Logistics(?:,\s*LLC)?\b/i,
    /broker(?: name)?\s*[:\-]\s*([^\n]+)/i,
    /carrier customer\s*[:\-]\s*([^\n]+)/i,
    /bill to\s*[:\-]\s*([^\n]+)/i,
    /customer\s*[:\-]\s*([^\n]+)/i,
    /from\s*[:\-]\s*([^\n]+)/i
  ]);
  const brokerEmail = firstNonEmpty(
    findPattern(text, [
      /([A-Za-z0-9._%+-]+@chrobinson\.com)/i,
      /([A-Za-z0-9._%+-]+@flinkfreight\.com)/i,
      /([A-Za-z0-9._%+-]+@firststarllc\.com)/i,
      /email\s*:\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i
    ])
  );
  const currency = parseCurrency(text, rateText);

  const pickupCity = firstNonEmpty(
    shipperBlock.location,
    pickup.location,
    parseLocationByPatterns(text, [
      /pickup(?: city)?\s*[:\-]\s*([^\n]+)/i,
      /pickup\s*#?\s*\d+\s+(?:city|location|address)?\s*[:\-]?\s*([^\n]+)/i,
      /origin\s*:\s*([^\n]+)/i,
      /pu\s*[:\-]\s*([^\n]+)/i,
      /shipper\s*[:\-]\s*([^\n]+)/i,
      /origin\s*[:\-]\s*([^\n]+)/i
    ])
  );

  const deliveryCity = firstNonEmpty(
    consigneeBlock.location,
    delivery.location,
    parseLocationByPatterns(text, [
      /delivery(?: city)?\s*[:\-]\s*([^\n]+)/i,
      /delivery\s*#?\s*\d+\s+(?:city|location|address)?\s*[:\-]?\s*([^\n]+)/i,
      /destination\s*:\s*([^\n]+)/i,
      /drop\s*[:\-]\s*([^\n]+)/i,
      /consignee\s*[:\-]\s*([^\n]+)/i,
      /destination\s*:\s*([^\n]+)/i
    ])
  );

  const baseResult = {
    load_id: firstNonEmpty(tql?.load_id, scotlynn?.load_id, normalizeLoadId(firstStar?.load_id), normalizeLoadId(oakroad?.load_id), loadId, fallback?.load_id),
    pu_number: null,
    pickup_location_name: null,
    pickup_street_address: null,
    pickup_city: firstNonEmpty(tql?.pickup_city, scotlynn?.pickup_city, sanitizeCity(chr?.pickup_city), sanitizeCity(firstStar?.pickup_city), sanitizeCity(oakroad?.pickup_city), sanitizeCity(numberedStops?.pickup_city), sanitizeCity(mcleodStops?.pickup_city), sanitizeCity(journeyStops?.pickup_city), sanitizeCity(pickupCity), fallback?.pickup_city),
    pickup_datetime: firstNonEmpty(tql?.pickup_datetime, scotlynn?.pickup_datetime, chr?.pickup_datetime, firstStar?.pickup_datetime, oakroad?.pickup_datetime, numberedStops?.pickup_datetime, mcleodStops?.pickup_datetime, journeyStops?.pickup_datetime, shipperBlock.start, pickup.start, fallback?.pickup_datetime),
    pickup_window_end: firstNonEmpty(tql?.pickup_window_end, scotlynn?.pickup_window_end, chr?.pickup_window_end, shipperBlock.end, pickup.end, fallback?.pickup_window_end),
    pars_paps: null,
    pickup_note: null,
    delivery_location_name: null,
    delivery_street_address: null,
    delivery_city: firstNonEmpty(tql?.delivery_city, scotlynn?.delivery_city, sanitizeCity(chr?.delivery_city), sanitizeCity(firstStar?.delivery_city), sanitizeCity(oakroad?.delivery_city), sanitizeCity(numberedStops?.delivery_city), sanitizeCity(mcleodStops?.delivery_city), sanitizeCity(journeyStops?.delivery_city), sanitizeCity(deliveryCity), fallback?.delivery_city),
    delivery_datetime: firstNonEmpty(tql?.delivery_datetime, scotlynn?.delivery_datetime, chr?.delivery_datetime, firstStar?.delivery_datetime, oakroad?.delivery_datetime, numberedStops?.delivery_datetime, mcleodStops?.delivery_datetime, journeyStops?.delivery_datetime, consigneeBlock.start, delivery.start, fallback?.delivery_datetime),
    delivery_window_end: firstNonEmpty(tql?.delivery_window_end, scotlynn?.delivery_window_end, chr?.delivery_window_end, consigneeBlock.end, delivery.end, fallback?.delivery_window_end),
    customs_broker: null,
    delivery_note: null,
    rate: firstNonEmpty(tql?.rate, scotlynn?.rate, chr?.rate, firstStar?.rate, oakroad?.rate, numberedStops?.rate, mcleodStops?.rate, extractRateValue(rateText), fallback?.rate),
    currency: firstNonEmpty(tql?.currency, scotlynn?.currency, chr?.currency, firstStar?.currency, oakroad?.currency, currency, fallback?.currency),
    miles: sanitizeMiles(firstNonEmpty(tql?.miles, scotlynn?.miles, chr?.miles, firstStar?.miles, oakroad?.miles, numberedStops?.miles, mcleodStops?.miles, parseMiles(milesText), fallback?.miles), text),
    broker_name: firstNonEmpty(
      tql?.broker_name,
      scotlynn?.broker_name,
      sanitizeBrokerName(chr?.broker_name),
      sanitizeBrokerName(firstStar?.broker_name),
      sanitizeBrokerName(oakroad?.broker_name),
      sanitizeBrokerName(companyNameFromEmail(brokerEmail)),
      sanitizeBrokerName(extractHeaderBroker(text)),
      sanitizeBrokerName(brokerName ? brokerName.replace(/[\s\-]+$/g, "") : null)
    )
  };

  if (env.geminiApiKey) {
    const geminiLoad = await parseWithGemini(text);
    if (geminiLoad) {
      const isValidDate = (v) => v && !isNaN(new Date(v).getTime());
      return {
        load_id: geminiLoad.load_id || baseResult.load_id,
        pu_number: geminiLoad.pu_number || baseResult.pu_number,
        pickup_location_name: geminiLoad.pickup_location_name || baseResult.pickup_location_name,
        pickup_street_address: geminiLoad.pickup_street_address || baseResult.pickup_street_address,
        pickup_city: geminiLoad.pickup_city || baseResult.pickup_city,
        pickup_datetime: isValidDate(geminiLoad.pickup_datetime) ? geminiLoad.pickup_datetime : baseResult.pickup_datetime,
        pickup_window_end: isValidDate(geminiLoad.pickup_window_end) ? geminiLoad.pickup_window_end : baseResult.pickup_window_end,
        pars_paps: geminiLoad.pars_paps || baseResult.pars_paps,
        pickup_note: geminiLoad.pickup_note || baseResult.pickup_note,
        delivery_location_name: geminiLoad.delivery_location_name || baseResult.delivery_location_name,
        delivery_street_address: geminiLoad.delivery_street_address || baseResult.delivery_street_address,
        delivery_city: geminiLoad.delivery_city || baseResult.delivery_city,
        delivery_datetime: isValidDate(geminiLoad.delivery_datetime) ? geminiLoad.delivery_datetime : baseResult.delivery_datetime,
        delivery_window_end: isValidDate(geminiLoad.delivery_window_end) ? geminiLoad.delivery_window_end : baseResult.delivery_window_end,
        customs_broker: geminiLoad.customs_broker || baseResult.customs_broker,
        delivery_note: geminiLoad.delivery_note || baseResult.delivery_note,
        rate: geminiLoad.rate !== null ? geminiLoad.rate : baseResult.rate,
        currency: geminiLoad.currency || baseResult.currency,
        miles: geminiLoad.miles !== null ? geminiLoad.miles : baseResult.miles,
        broker_name: geminiLoad.broker_name || baseResult.broker_name
      };
    }
  }

  return baseResult;
}

export async function extractLoadFromFile(base64Data, fileName) {
  if (!base64Data) {
    throw new Error("No file data provided");
  }

  // Parse data URL if present
  const match = base64Data.match(/^data:([^;]+);base64,(.+)$/);
  const base64Str = match ? match[2] : base64Data;
  const mimeType = match ? match[1] : null;

  const buffer = Buffer.from(base64Str, "base64");
  const ext = path.extname(fileName || "").toLowerCase();

  let text = "";

  if (ext === ".pdf" || mimeType === "application/pdf") {
    // Write buffer to a temp file, then read it
    const tempDir = os.tmpdir();
    const tempFilePath = path.join(tempDir, `tms-upload-${Date.now()}-${fileName || "doc.pdf"}`);
    try {
      await fs.writeFile(tempFilePath, buffer);
      text = await readDocumentContent(tempFilePath);
    } finally {
      // Clean up temp file
      await fs.unlink(tempFilePath).catch(() => {});
    }
  } else if (
    [".png", ".jpg", ".jpeg", ".bmp", ".gif", ".webp"].includes(ext) ||
    (mimeType && mimeType.startsWith("image/"))
  ) {
    // Run OCR on screenshot/image
    const worker = await createWorker("eng");
    try {
      const result = await worker.recognize(buffer);
      text = result.data?.text || "";
    } finally {
      await worker.terminate();
    }
  } else {
    // Try reading as text fallback (e.g. txt, csv, eml)
    text = buffer.toString("utf8");
  }

  if (!text) {
    throw new Error("Could not extract any text from the uploaded file.");
  }

  // Run the extracted text through the existing rate con text parser
  const parsedLoad = await extractLoadFromEmail(text);
  return {
    ...parsedLoad,
    raw_text_preview: text.slice(0, 1000) // return snippet of text for debugging/review
  };
}

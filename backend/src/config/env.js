import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || "",
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
  loadDocumentsRoot: process.env.LOAD_DOCUMENTS_ROOT || "./storage/loads",
  confirmationsRoot: process.env.CONFIRMATIONS_ROOT || "./storage/confirmations",
  pdfOcrCommand: process.env.PDF_OCR_COMMAND || "",
  timezone: process.env.TIMEZONE || "America/Toronto",
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  opencageApiKey: process.env.OPENCAGE_API_KEY || "",
  locationIqApiKey: process.env.LOCATIONIQ_API_KEY || "",
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom: process.env.SMTP_FROM || "",
  adminAlertEmail: process.env.ADMIN_ALERT_EMAIL || "",
  eldUsername: process.env.ELD_USERNAME || "",
  eldPassword: process.env.ELD_PASSWORD || "",
  eldClientId: Number(process.env.ELD_CLIENT_ID || 107821),
  eldEnabled: process.env.ELD_ENABLED === "true",
  eldSyncIntervalMs: Number(process.env.ELD_SYNC_INTERVAL_MS || 120000)
};

// Log what we're receiving (without exposing secrets in production)
console.log("Environment check:", {
  hasDatabaseUrl: !!process.env.DATABASE_URL,
  databaseUrlLength: process.env.DATABASE_URL ? process.env.DATABASE_URL.length : 0,
  hasJwtSecret: !!process.env.JWT_SECRET,
  jwtSecretLength: process.env.JWT_SECRET ? process.env.JWT_SECRET.length : 0,
  hasGeminiApiKey: !!process.env.GEMINI_API_KEY,
  nodeEnv: process.env.NODE_ENV
});

if (!env.databaseUrl) {
  throw new Error("Missing required environment variable: DATABASE_URL");
}

if (!env.jwtSecret) {
  throw new Error("Missing required environment variable: JWT_SECRET");
}

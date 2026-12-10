import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { query } from "../db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const staticCarrierLogoPath = path.resolve(__dirname, "../assets/carrierloop_logo.png");
const staticLogoPath = path.resolve(__dirname, "../assets/logo.png");

export function getStaticLogoInfo() {
  const targetPath = fs.existsSync(staticLogoPath)
    ? staticLogoPath
    : (fs.existsSync(staticCarrierLogoPath) ? staticCarrierLogoPath : null);

  if (!targetPath) {
    return { buffer: null, dataUri: "" };
  }

  try {
    const ext = path.extname(targetPath).slice(1).toLowerCase();
    const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png";
    const buffer = fs.readFileSync(targetPath);
    const dataUri = `data:${mime};base64,${buffer.toString("base64")}`;
    return { buffer, dataUri, filePath: targetPath };
  } catch (err) {
    console.error("Failed to read static logo file:", err);
    return { buffer: null, dataUri: "" };
  }
}

export function parseLogoSource(logoUrl) {
  if (logoUrl && typeof logoUrl === "string" && logoUrl.startsWith("data:image/")) {
    try {
      const match = logoUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
      if (match) {
        const mime = `image/${match[1]}`;
        const base64Data = match[2];
        const buffer = Buffer.from(base64Data, "base64");
        return {
          hasLogo: true,
          logoBuffer: buffer,
          logoUri: logoUrl,
          mime
        };
      }
    } catch (err) {
      console.warn("Failed to parse base64 logo URL:", err);
    }
  }

  // Fallback to static logo
  const staticLogo = getStaticLogoInfo();
  return {
    hasLogo: !!staticLogo.buffer,
    logoBuffer: staticLogo.buffer,
    logoUri: staticLogo.dataUri,
    filePath: staticLogo.filePath
  };
}

export const DEFAULT_COMPANY = {
  name: process.env.COMPANY_NAME || "Your Carrier Name",
  address: process.env.COMPANY_ADDRESS || "123 Main Street",
  city: process.env.COMPANY_CITY || "City, State/Province, Postal",
  phone: process.env.COMPANY_PHONE || "(555) 000-0000",
  phone2: process.env.COMPANY_PHONE_2 || "",
  email: process.env.COMPANY_EMAIL || "dispatch@example.com",
  remitEmail: process.env.COMPANY_REMIT_EMAIL || process.env.COMPANY_EMAIL || "billing@example.com",
  website: process.env.COMPANY_WEBSITE || "www.example.com",
  mcNo: process.env.COMPANY_MC_NO || "000000",
  businessNo: process.env.COMPANY_BUSINESS_NO || "000000000"
};

/**
 * Resolves company branding (name, contact info, logo buffer, and logo data URI)
 * given an organizationId, with fallback to default company settings.
 * @param {string|number} [organizationId]
 * @returns {Promise<Object>}
 */
export async function resolveOrganizationBranding(organizationId = null) {
  let orgRow = null;

  try {
    if (organizationId) {
      const res = await query(
        `SELECT id, name, address, city, state, zip, country, phone, email, website, logo_url 
         FROM organizations 
         WHERE id = $1`,
        [organizationId]
      );
      if (res.rows && res.rows[0]) {
        orgRow = res.rows[0];
      }
    }

    if (!orgRow) {
      // Pick the primary active organization with a logo, or the first organization
      const resWithLogo = await query(
        `SELECT id, name, address, city, state, zip, country, phone, email, website, logo_url 
         FROM organizations 
         WHERE logo_url IS NOT NULL 
         ORDER BY created_at ASC 
         LIMIT 1`
      );
      if (resWithLogo.rows && resWithLogo.rows[0]) {
        orgRow = resWithLogo.rows[0];
      } else {
        const resFirst = await query(
          `SELECT id, name, address, city, state, zip, country, phone, email, website, logo_url 
           FROM organizations 
           ORDER BY created_at ASC 
           LIMIT 1`
        );
        if (resFirst.rows && resFirst.rows[0]) {
          orgRow = resFirst.rows[0];
        }
      }
    }
  } catch (err) {
    console.warn("Error querying organization branding from DB, using defaults:", err.message);
  }

  const parsedLogo = parseLogoSource(orgRow?.logo_url);

  const cityFormatted = orgRow
    ? [orgRow.city, orgRow.state, orgRow.zip, orgRow.country].filter(Boolean).join(", ")
    : DEFAULT_COMPANY.city;

  return {
    name: orgRow?.name ? orgRow.name.toUpperCase() : DEFAULT_COMPANY.name,
    address: orgRow?.address || DEFAULT_COMPANY.address,
    city: cityFormatted || DEFAULT_COMPANY.city,
    phone: orgRow?.phone || DEFAULT_COMPANY.phone,
    email: orgRow?.email || DEFAULT_COMPANY.email,
    website: orgRow?.website || DEFAULT_COMPANY.website,
    mcNo: DEFAULT_COMPANY.mcNo,
    businessNo: DEFAULT_COMPANY.businessNo,
    hasLogo: parsedLogo.hasLogo,
    logoBuffer: parsedLogo.logoBuffer,
    logoUri: parsedLogo.logoUri,
    rawLogoUrl: orgRow?.logo_url || null
  };
}

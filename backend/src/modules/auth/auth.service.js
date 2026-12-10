import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query, pool } from "../../db/pool.js";
import { env } from "../../config/env.js";
import { logActivity } from "../activity/activity.service.js";
import { sendAdminRegistrationAlert } from "../../utils/email.js";

function serializeUser(user) {
  return {
    id: user.id,
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    is_active: user.is_active,
    organization_id: user.organization_id,
    organization_name: user.organization_name || null,
    organization_status: user.organization_status || null,
    organization_address: user.organization_address || null,
    organization_city: user.organization_city || null,
    organization_state: user.organization_state || null,
    organization_zip: user.organization_zip || null,
    organization_country: user.organization_country || null,
    organization_phone: user.organization_phone || null,
    organization_email: user.organization_email || null,
    organization_website: user.organization_website || null,
    organization_logo_url: user.organization_logo_url || null,
    whatsapp_number: user.whatsapp_number || null,
    permissions: user.permissions || []
  };
}

async function fetchUserAuthContext(whereClause, value) {
  const result = await query(
    `SELECT u.id,
            u.name,
            u.email,
            u.password_hash,
            u.role,
            u.is_active,
            u.whatsapp_number,
            u.organization_id,
            o.name AS organization_name,
            o.status AS organization_status,
            o.address AS organization_address,
            o.city AS organization_city,
            o.state AS organization_state,
            o.zip AS organization_zip,
            o.country AS organization_country,
            o.phone AS organization_phone,
            o.email AS organization_email,
            o.website AS organization_website,
            o.logo_url AS organization_logo_url,
            COALESCE(
              ARRAY_AGG(DISTINCT rp.permission_code ORDER BY rp.permission_code)
              FILTER (WHERE rp.permission_code IS NOT NULL),
              ARRAY[]::TEXT[]
            ) AS permissions
     FROM users u
     LEFT JOIN organizations o ON o.id = u.organization_id
     LEFT JOIN role_permissions rp ON rp.role_code = u.role
     WHERE ${whereClause}
     GROUP BY u.id, o.name, o.status, o.address, o.city, o.state, o.zip, o.country, o.phone, o.email, o.website, o.logo_url`,
    [value]
  );

  const row = result.rows[0];
  if (!row) return null;
  return {
    ...row,
    permissions: row.permissions || []
  };
}

// Cache state
const userCache = new Map();
const CACHE_TTL_MS = 30000; // 30 seconds cache

export function clearUserCache(userId) {
  if (userId) {
    userCache.delete(userId);
  } else {
    userCache.clear();
  }
}

export async function getUserAuthContextById(userId) {
  const now = Date.now();
  const cached = userCache.get(userId);
  if (cached && (now - cached.timestamp < CACHE_TTL_MS)) {
    return cached.data;
  }
  const data = await fetchUserAuthContext("u.id = $1", userId);
  if (data) {
    userCache.set(userId, { data, timestamp: now });
  }
  return data;
}

export async function getUserAuthContextByEmail(email) {
  return fetchUserAuthContext("u.email = $1", email);
}

export async function login(email, password) {
  const user = await getUserAuthContextByEmail(email);
  if (!user) {
    const error = new Error("Invalid credentials");
    error.status = 401;
    throw error;
  }

  const isValid = await bcrypt.compare(password, user.password_hash);
  if (!isValid) {
    const error = new Error("Invalid credentials");
    error.status = 401;
    throw error;
  }

  const orgStatus = user.organization_status;
  if (orgStatus === "pending") {
    const error = new Error("Your carrier company registration is pending administrator approval.");
    error.status = 403;
    throw error;
  }
  if (orgStatus === "rejected") {
    const error = new Error("Your carrier company registration has been rejected.");
    error.status = 403;
    throw error;
  }
  if (orgStatus === "suspended") {
    const error = new Error("Your organization account has been suspended. Please contact support.");
    error.status = 403;
    throw error;
  }

  if (!user.is_active) {
    const error = new Error("User account is inactive");
    error.status = 403;
    throw error;
  }

  const token = jwt.sign(
    { sub: user.id, organization_id: user.organization_id }, 
    env.jwtSecret, 
    { expiresIn: env.jwtExpiresIn }
  );

  const serialized = serializeUser(user);
  logActivity(user.id, serialized.name, "Logged in", "user", user.id);

  return {
    token,
    user: serialized
  };
}

export function sanitizeAuthUser(user) {
  return serializeUser(user);
}

export async function register({ companyName, fullName, email, password }) {
  // Check if email already exists
  const existingUser = await getUserAuthContextByEmail(email);
  if (existingUser) {
    const error = new Error("Email address is already registered");
    error.status = 400;
    throw error;
  }

  // Create slug from company name
  let slug = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  
  if (!slug) {
    slug = "carrier";
  }

  // Check if slug is unique, otherwise append a short random suffix
  const existingOrg = await query("SELECT id FROM organizations WHERE slug = $1", [slug]);
  if (existingOrg.rows.length > 0) {
    slug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, 10);

  // Execute in a transaction
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Create Organization
    const orgRes = await client.query(
      `INSERT INTO organizations (name, slug) 
       VALUES ($1, $2) 
       RETURNING id, name, slug`,
      [companyName, slug]
    );
    const org = orgRes.rows[0];

    // 2. Create Admin User (linked to organization)
    const userRes = await client.query(
      `INSERT INTO users (name, email, password_hash, role, organization_id) 
       VALUES ($1, $2, $3, 'admin', $4) 
       RETURNING id, name, email, role, organization_id, is_active`,
      [fullName, email, passwordHash, org.id]
    );
    const user = userRes.rows[0];

    await client.query("COMMIT");

    // Send admin onboarding alert email asynchronously (non-blocking)
    sendAdminRegistrationAlert(org, user).catch((mailErr) => {
      console.error("[Email Error] Failed to send admin alert email:", mailErr.message);
    });

    const serialized = serializeUser({ ...user, organization_name: org.name });
    logActivity(user.id, serialized.name, "Registered company and account", "user", user.id);

    return {
      success: true,
      message: "Registration successful! Your account is pending administrator approval.",
      user: {
        id: serialized.id,
        name: serialized.name,
        email: serialized.email,
        organization_id: serialized.organization_id
      }
    };

  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

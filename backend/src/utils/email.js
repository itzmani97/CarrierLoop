import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transporter = null;

// Determine if we have SMTP configured
const isSmtpConfigured = !!(env.smtpHost && env.smtpUser && env.smtpPass);

if (isSmtpConfigured) {
  console.log(`[SMTP Configured] Creating mail transporter for ${env.smtpHost}:${env.smtpPort}`);
  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure, // true for port 465, false for 587/25
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass
    },
    // Required TLS setting for Office 365 / GoDaddy to avoid encryption handshake issues
    tls: {
      rejectUnauthorized: false
    }
  });
} else {
  console.log("[SMTP Not Configured] Email service running in CONSOLE MOCK mode.");
}

/**
 * Send a generic email with dynamic fallback to terminal logging.
 */
export async function sendEmail({ to, subject, text, html }) {
  const from = env.smtpFrom || `"TMS Mailer" <${env.smtpUser || "noreply@example.com"}>`;

  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html
      });
      console.log(`[Email Sent] MessageID: ${info.messageId} to ${to}`);
      return info;
    } catch (err) {
      console.error("[Email Error] Failed to send email via SMTP:", err.message);
      // Fallback log instead of crashing
      logMockEmail({ from, to, subject, text });
      return null;
    }
  } else {
    logMockEmail({ from, to, subject, text });
    return null;
  }
}

function logMockEmail({ from, to, subject, text }) {
  console.log("\n=================== MOCK EMAIL LOG ===================");
  console.log(`FROM:    ${from}`);
  console.log(`TO:      ${to}`);
  console.log(`SUBJECT: ${subject}`);
  console.log("----------------------------------------------------");
  console.log(text);
  console.log("======================================================\n");
}

/**
 * Send an email alert to the platform owner (admin) when a new carrier registers.
 */
export async function sendAdminRegistrationAlert(org, adminUser) {
  const adminEmail = env.adminAlertEmail || env.smtpUser || env.smtpFrom || "";
  if (!adminEmail) {
    console.log(`[Admin Registration Alert] New carrier pending approval: ${org.name} (${adminUser.email})`);
    return null;
  }
  const subject = `[CarrierLoop] New Carrier Onboarding: ${org.name}`;
  const text = `
Hello Platform Administrator,

A new carrier company has registered on CarrierLoop and is pending approval:

Company Details:
- Name: ${org.name}
- Slug: ${org.slug}
- Registered On: ${new Date().toLocaleString()}

Administrator Details:
- Name: ${adminUser.name}
- Email: ${adminUser.email}

Please log in to your CarrierLoop account, navigate to the Users -> Carrier Registrations panel, and Accept or Reject this registration.

Best regards,
CarrierLoop Automated Mailer
`;

  const html = `
<h3>New Carrier Onboarding Registration</h3>
<p>A new carrier company has registered on CarrierLoop and is pending approval:</p>
<table style="border-collapse: collapse; width: 100%; max-width: 500px; margin-bottom: 20px;">
  <tr>
    <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Company Name:</td>
    <td style="padding: 8px; border: 1px solid #ddd;">${org.name}</td>
  </tr>
  <tr>
    <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Slug:</td>
    <td style="padding: 8px; border: 1px solid #ddd;"><code>${org.slug}</code></td>
  </tr>
  <tr>
    <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Admin User:</td>
    <td style="padding: 8px; border: 1px solid #ddd;">${adminUser.name} (${adminUser.email})</td>
  </tr>
</table>
<p>Please log in to the platform administrator portal, open <strong>Users -> Carrier Registrations</strong>, and review this request.</p>
<p><em>Best regards,<br/>CarrierLoop Automated Mailer</em></p>
`;

  return sendEmail({ to: adminEmail, subject, text, html });
}

/**
 * Send an email notification to the carrier admin when their account is Approved (Active).
 */
export async function sendCarrierApprovalNotification(email, companyName) {
  const subject = `[CarrierLoop] Your carrier account has been approved!`;
  const text = `
Hello,

Great news! Your carrier registration for "${companyName}" on CarrierLoop has been approved by the system administrator.

You can now log in to your account using your registered email address and password.

Login here: ${env.clientUrl.split(",")[0] || "http://localhost:5173"}

Best regards,
CarrierLoop Automated Mailer
`;

  const html = `
<h3>Carrier Account Approved</h3>
<p>Hello,</p>
<p>Great news! Your carrier registration for <strong>"${companyName}"</strong> on CarrierLoop has been approved by the system administrator.</p>
<p>You can now log in to your account using your registered email address and password.</p>
<p><a href="${env.clientUrl.split(",")[0] || "http://localhost:5173"}" style="display: inline-block; padding: 10px 20px; background-color: #10B981; color: white; text-decoration: none; border-radius: 4px; font-weight: bold;">Log In to TMS</a></p>
<p><em>Best regards,<br/>CarrierLoop Automated Mailer</em></p>
`;

  return sendEmail({ to: email, subject, text, html });
}

/**
 * Send an email notification to the carrier admin if their account is Rejected.
 */
export async function sendCarrierRejectionNotification(email, companyName) {
  const subject = `[CarrierLoop] Your carrier account registration status`;
  const text = `
Hello,

Thank you for registering on CarrierLoop. 

We regret to inform you that your carrier account registration for "${companyName}" was not approved by the system administrator at this time.

If you believe this is in error, please contact support.

Best regards,
CarrierLoop Automated Mailer
`;

  const html = `
<h3>Carrier Account Status Update</h3>
<p>Hello,</p>
<p>Thank you for registering on CarrierLoop.</p>
<p>We regret to inform you that your carrier account registration for <strong>"${companyName}"</strong> was not approved by the system administrator at this time.</p>
<p>If you believe this is in error, please contact support.</p>
<p><em>Best regards,<br/>CarrierLoop Automated Mailer</em></p>
`;

  return sendEmail({ to: email, subject, text, html });
}

import nodemailer from 'nodemailer';
import axios from "axios";

const AUTHORITY = "https://login.microsoftonline.com"; // Azure AD authority URL

const getAccessToken = async () => {
  const CLIENT_ID = process.env.CLIENT_ID;
  const CLIENT_SECRET = process.env.CLIENT_SECRET;
  const TENANT_ID = process.env.TENANT_ID;
  const tokenUrl = `${AUTHORITY}/${TENANT_ID}/oauth2/v2.0/token`;

  const data = new URLSearchParams({
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  const response = await axios.post(tokenUrl, data);
  return response.data.access_token;
};

const resolveSmtpConfig = () => {
  const host = (process.env.SMTP_HOST || process.env.MAIL_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || process.env.MAIL_PORT) || 587;
  const secureEnv = process.env.SMTP_SECURE;
  const secure =
    secureEnv !== undefined && String(secureEnv).trim() !== ""
      ? String(secureEnv).trim().toLowerCase() === "true"
      : port === 465;
  const user = (process.env.SMTP_USER || process.env.MAIL_USER || "").trim();
  const pass = process.env.SMTP_PASS || process.env.MAIL_PASSWORD || "";
  const from = (process.env.MAIL_FROM || user || "").trim();

  if (!host || !user || !pass) {
    return null;
  }

  return { host, port, secure, user, pass, from };
};

const getSmtpTransporter = () => {
  const cfg = resolveSmtpConfig();
  if (!cfg) return null;

  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
};

export const verifyEmailTransport = async () => {
  const cfg = resolveSmtpConfig();
  if (!cfg) {
    console.warn(
      "[EmailService] SMTP not configured (set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM)."
    );
    return { ok: false, message: "SMTP environment variables are not configured." };
  }

  const transporter = getSmtpTransporter();
  try {
    await transporter.verify();
    console.log(
      `[EmailService] SMTP connection verified (${cfg.host}:${cfg.port}, secure=${cfg.secure})`
    );
    return { ok: true, host: cfg.host, port: cfg.port, secure: cfg.secure };
  } catch (err) {
    console.error(
      `[EmailService] SMTP verification failed (${cfg.host}:${cfg.port}):`,
      err.message
    );
    return { ok: false, message: err.message };
  } finally {
    transporter.close();
  }
};

export const sendEmail = async (to, subject, htmlContent, options = {}) => {
  const { attachments = [], skipGlobalCc = false, customTransporter = null } = options;
  let ownTransporter = null;

  try {
    if (!to || typeof to !== "string" || !to.trim()) {
      throw new Error("Invalid recipient ('to') email address.");
    }
    const recipient = to.trim();

    // 1. Prefer injected or configured SMTP (Nodemailer) if present
    const cfg = resolveSmtpConfig();
    ownTransporter = customTransporter ? null : getSmtpTransporter();
    const smtpTransporter = customTransporter || ownTransporter;
    if (smtpTransporter) {
      const fromAddress = cfg?.from || process.env.MAIL_FROM || "noreply@visteon.local";
      const mailOptions = {
        from: fromAddress,
        to: recipient,
        subject,
        html: htmlContent,
        attachments: (attachments || []).map((att) => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType || "application/pdf",
        })),
      };
      const info = await smtpTransporter.sendMail(mailOptions);
      if (!info || (Array.isArray(info.rejected) && info.rejected.includes(recipient))) {
        throw new Error(`SMTP provider rejected recipient ${recipient}.`);
      }
      console.log("[EmailService] SMTP email accepted:", info?.messageId || "ok");
      return { status: "success", message: "Email sent successfully", messageId: info?.messageId || "" };
    }

    // 2. Microsoft Graph API fallback when Azure credentials exist
    if (!process.env.CLIENT_ID || !process.env.CLIENT_SECRET || !process.env.TENANT_ID) {
      const cfgErr =
        "SMTP / email provider is not configured in backend/.env (set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM).";
      console.error("[EmailService] Configuration missing for recipient:", recipient, "-", cfgErr);
      return {
        status: "error",
        message: cfgErr,
      };
    }

    const accessToken = await getAccessToken();
    if (!accessToken) {
      throw new Error("Access token is missing or invalid.");
    }

    let ccRecipients = [];
    if (!skipGlobalCc && process.env.CC_EMAILS) {
      let ccEmails = process.env.CC_EMAILS;
      try {
        const parsed = JSON.parse(ccEmails);
        ccEmails = Array.isArray(parsed) ? parsed : ccEmails.split(",");
      } catch {
        ccEmails = ccEmails.split(",");
      }

      ccRecipients = ccEmails
        .filter((email) => email && typeof email === "string")
        .map((email) => ({
          emailAddress: { address: email.trim() },
        }));
    }

    const graphAttachments = (attachments || []).map((att) => ({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: att.filename,
      contentType: att.contentType || "application/pdf",
      contentBytes: Buffer.isBuffer(att.content)
        ? att.content.toString("base64")
        : Buffer.from(att.content).toString("base64"),
    }));

    const emailData = {
      message: {
        subject,
        body: {
          contentType: "HTML",
          content: htmlContent,
        },
        toRecipients: [{ emailAddress: { address: recipient } }],
        ccRecipients: ccRecipients.length > 0 ? ccRecipients : undefined,
        attachments: graphAttachments.length > 0 ? graphAttachments : undefined,
      },
    };

    const response = await axios.post(
      "https://graph.microsoft.com/v1.0/users/fleetacc@visteon.com/sendMail",
      emailData,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    console.log("Email sent successfully:", response.status, response.data);
    return { status: "success", message: "Email sent successfully" };
  } catch (error) {
    if (error.response) {
      console.error("[EmailService] Graph Error Status:", error.response.status);
    } else {
      console.error("[EmailService] Error:", error.message);
    }
    return { status: "error", message: error.message };
  } finally {
    if (ownTransporter) {
      ownTransporter.close();
    }
  }
};
import nodemailer, { type Mail as Transporter } from "nodemailer";
import { getSettings } from "../settings";

/**
 * SMTP mail (spec §9.4), set up in Settings › Email (falls back to the
 * SMTP_* values in .env). Not configured = schedules still run; files stay
 * in Report history.
 */

const EMAIL_KEYS = ["email.host", "email.port", "email.user", "email.password", "email.security", "email.fromName", "email.fromAddress"] as const;

async function emailSettings() {
  return getSettings(EMAIL_KEYS);
}

export async function mailConfigured() {
  return Boolean((await emailSettings())["email.host"]);
}

export interface Mail {
  to: string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

/** Test hook (nodemailer's JSON transport); when set, it is used instead of SMTP. */
let override: Transporter | null = null;
let cached: { key: string; transport: Transporter } | null = null;

/** Last send result, for the System page. */
export const mailStatus: { lastSentAt: Date | null; lastError: string | null; lastErrorAt: Date | null } = { lastSentAt: null, lastError: null, lastErrorAt: null };

async function transporter() {
  if (override) return override;
  const s = await emailSettings();
  const key = JSON.stringify(EMAIL_KEYS.map((k) => s[k]));
  if (cached?.key === key) return cached.transport;
  const transport = nodemailer.createTransport({
    host: s["email.host"],
    port: s["email.port"],
    secure: s["email.security"] === "SSL",
    requireTLS: s["email.security"] === "STARTTLS",
    ignoreTLS: s["email.security"] === "NONE",
    auth: s["email.user"] ? { user: s["email.user"], pass: s["email.password"] } : undefined,
  });
  cached = { key, transport };
  return transport;
}

export async function sendMail(mail: Mail) {
  if (!override && !(await mailConfigured())) throw new Error("SMTP is not set up");
  const s = await emailSettings();
  try {
    await (await transporter()).sendMail({
      from: `${s["email.fromName"]} <${s["email.fromAddress"]}>`,
      to: mail.to.join(", "),
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      attachments: mail.attachments,
    });
    mailStatus.lastSentAt = new Date();
  } catch (e) {
    mailStatus.lastError = e instanceof Error ? e.message.slice(0, 300) : String(e);
    mailStatus.lastErrorAt = new Date();
    throw e;
  }
}

/** Test hook: replace the transport (e.g. nodemailer's JSON transport). */
export function setMailTransport(t: Transporter | null) {
  override = t;
}

/** Report recipients outside the organisation are refused (Settings › Scores and reports). */
export async function allowedEmailDomains() {
  return (await getSettings(["reports.emailDomains"]))["reports.emailDomains"];
}

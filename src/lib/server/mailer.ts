import nodemailer from "nodemailer";

export type MailAttachment = { filename: string; path?: string; content?: string; encoding?: "base64"; contentType?: string };

export function mailReady() {
  return !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

/**
 * Sends one email from the FR team's Gmail with the member's name on it. Replies go to the member,
 * who also gets a BCC copy. Returns a readable error instead of throwing.
 */
export async function sendFromTeamGmail(m: {
  senderName: string;
  senderEmail: string;
  to: string;
  subject: string;
  text: string;
  attachments?: MailAttachment[];
}): Promise<{ ok: true; messageId: string } | { ok: false; error: string }> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return { ok: false, error: "Sending from the site isn't set up yet." };
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  try {
    const info = await transport.sendMail({
      from: { name: `${m.senderName || "IEEE MET"} | IEEE MET FR`, address: user },
      to: m.to,
      replyTo: m.senderEmail ? { name: m.senderName, address: m.senderEmail } : undefined,
      bcc: m.senderEmail || undefined,
      subject: m.subject,
      text: m.text,
      attachments: m.attachments ?? [],
    });
    return { ok: true, messageId: info.messageId ?? "" };
  } catch (e) {
    const msg = (e as Error).message;
    if (/Invalid login|Username and Password not accepted|535/i.test(msg)) {
      return { ok: false, error: "Gmail rejected the app password. Check GMAIL_USER and GMAIL_APP_PASSWORD." };
    }
    return { ok: false, error: `Gmail couldn't send it: ${msg}`.slice(0, 240) };
  }
}

/** Sends a designed (HTML) system email from the team Gmail, e.g. password resets. */
export async function sendSystemEmail(m: { to: string; subject: string; text: string; html: string }) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) throw new Error("Gmail isn't set up");
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  await transport.sendMail({ from: { name: "FR Hub | IEEE MET", address: user }, to: m.to, subject: m.subject, text: m.text, html: m.html });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validEmail = (v: string) => EMAIL_RE.test(v) && v.length <= 254;

/** Only files uploaded through FR Hub's Blob storage may be attached by link. */
export function blobUrlOk(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/** Cairo calendar day ("2026-11-29"), used for daily limits and logs. */
export function cairoDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);
}

import { connection } from "next/server";
import nodemailer from "nodemailer";
import { json } from "@/lib/server/auth";
import { validEmail } from "@/lib/server/mailer";
import { TEAM_ADMINS, audienceFor, buildSupport, findMail, mailVars, renderTeamMail, type Focus } from "@/lib/team-mail";
import { SITE, loadRecipients, loadSaved, mailCaller, writeLog } from "@/lib/server/team-mail-server";

export const maxDuration = 60;
const MAX_PEOPLE = 80;

export async function POST(req: Request) {
  await connection();
  const auth = await mailCaller(req);
  if (auth instanceof Response) return auth;
  const { me, token } = auth;
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return json({ error: "Sending from the site isn't set up yet." }, 503);

  const b = ((await req.json().catch(() => null)) ?? {}) as { id?: string; focus?: string; fields?: Record<string, unknown>; note?: string; to?: unknown; testTo?: unknown };
  const saved = await loadSaved(token);
  const def = findMail(String(b.id ?? ""), saved.custom);
  if (!def) return json({ error: "Unknown email." }, 400);
  const focus: Focus = b.focus === "emails" ? "emails" : "collect";
  const isTest = typeof b.testTo === "string" && !!b.testTo.trim();
  const fields: Record<string, string> = {};
  for (const f of def.fields) {
    let v = typeof b.fields?.[f.key] === "string" ? (b.fields[f.key] as string).trim().slice(0, 300) : "";
    // a test can leave details empty: the hint text stands in, so there is always something to look at
    if (!v && isTest) v = f.default || f.placeholder || "";
    if (f.required && !v) return json({ error: `Fill in "${f.label}" first.` }, 400);
    if (v && f.url && !isTest && !/^https?:\/\/\S+$/i.test(v)) return json({ error: `"${f.label}" must be a full link starting with https://` }, 400);
    fields[f.key] = v;
  }
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";

  // Test send: one email to an address the sender types, with sample progress numbers. Nothing is logged and no member is touched.
  if (isTest) {
    const to = String(b.testTo).trim();
    if (!validEmail(to)) return json({ error: "That test address doesn't look like an email." }, 400);
    const team = await loadRecipients(token, true);
    const support = buildSupport(team);
    const senderName = TEAM_ADMINS.find((a) => a.email === me.email.trim().toLowerCase())?.name ?? me.name;
    const sample = { name: me.name || "Test", logged: 12, scheduled: 0 };
    const content = saved.overrides[def.id] ?? def.defaults;
    const m = renderTeamMail({ def, content, vars: mailVars({ fields, focus, recipient: sample, sender: senderName }), fields, focus, recipientName: sample.name, note, site: SITE, support, sender: senderName });
    const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
    try {
      await t.sendMail({ from: { name: `${senderName} | IEEE MET FR`, address: user }, to, replyTo: me.replyEmail ? { name: senderName, address: me.replyEmail } : undefined, subject: `[Test] ${m.subject}`, text: m.text, html: m.html });
    } catch (e) {
      return json({ error: `Gmail couldn't send the test: ${(e as Error).message}`.slice(0, 240) }, 502);
    }
    return json({ ok: true, test: true, to });
  }

  const ids = Array.isArray(b.to) ? b.to.filter((x): x is string => typeof x === "string") : [];
  if (!ids.length) return json({ error: "Pick at least one person." }, 400);
  if (ids.length > MAX_PEOPLE) return json({ error: `Send to ${MAX_PEOPLE} people or fewer at a time.` }, 400);

  const team = await loadRecipients(token, true);
  const allowed = audienceFor(def, team);
  const chosen = ids.map((id) => allowed.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t && validEmail(t.email));
  if (!chosen.length) return json({ error: "None of the people you picked can receive email." }, 400);

  const content = saved.overrides[def.id] ?? def.defaults;
  const support = buildSupport(team);
  const senderName = TEAM_ADMINS.find((a) => a.email === me.email.trim().toLowerCase())?.name ?? me.name;
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass }, pool: true, maxConnections: 2 });
  let sent = 0;
  const failed: string[] = [];
  for (const r of chosen) {
    const vars = mailVars({ fields, focus, recipient: r, sender: senderName });
    const m = renderTeamMail({ def, content, vars, fields, focus, recipientName: r.name, note, site: SITE, support, sender: senderName });
    try {
      await transport.sendMail({
        from: { name: `${senderName} | IEEE MET FR`, address: user },
        to: r.email,
        replyTo: me.replyEmail ? { name: senderName, address: me.replyEmail } : undefined,
        subject: m.subject,
        text: m.text,
        html: m.html,
      });
      sent++;
    } catch {
      failed.push(r.name);
    }
  }
  transport.close();
  await writeLog(token, { kind: def.id, senderId: me.uid, senderName, count: sent, failed: failed.length, at: new Date(), subject: def.title }).catch(() => {});
  if (!sent) return json({ error: "Gmail couldn't send these. Check the Gmail app password and try again." }, 502);
  return json({ ok: true, sent, failed });
}


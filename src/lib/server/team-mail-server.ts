import { getCaller, isFail, json, FB_PROJECT, type Caller } from "@/lib/server/auth";
import { fieldsOf, fromFs, serviceAccountReady, serviceToken, type FsValue } from "@/lib/server/gcp";
import { all } from "@/lib/server/hr-stats";
import { MONTH_START } from "@/lib/scoring";
import { MAIL_DEFS, TEAM_ADMINS, type CustomMail, type MailContent, type MailRecipient } from "@/lib/team-mail";

const API = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;
export const SITE = process.env.SITE_URL ?? "https://fr-team.vercel.app";

/** HR accounts and admins can use team mails. Everyone else is turned away. */
export async function mailCaller(req: Request): Promise<{ me: Caller; token: string } | Response> {
  const me = await getCaller(req, { hr: true });
  if (isFail(me)) return json({ error: me.error }, me.status);
  if (me.role !== "hr" && me.role !== "admin") return json({ error: "Team mails are for HR and admins." }, 403);
  if (!serviceAccountReady()) return json({ error: "The server isn't set up for team mails yet." }, 503);
  return { me, token: await serviceToken() };
}

const ms = (v: unknown) => (typeof v === "string" ? Date.parse(v) || 0 : 0);

/** Members plus Omar and Basmala. With `everyone`, also every HR account and every admin. */
export async function loadRecipients(token: string, everyone = false): Promise<MailRecipient[]> {
  const [users, sponsors, logs, scheduled] = await Promise.all([
    all(token, "users", ["name", "email", "role", "approved", "rejected", "position"]),
    all(token, "sponsors", ["ownerId", "createdAt"]),
    all(token, "emailLogs", ["senderId", "sentAt"]),
    all(token, "scheduledEmails", ["senderId", "status", "sendAt"]),
  ]);
  const logged = new Map<string, number>();
  for (const s of sponsors) if (ms(s.createdAt) >= MONTH_START) logged.set(String(s.ownerId), (logged.get(String(s.ownerId)) ?? 0) + 1);
  const sched = new Map<string, number>();
  const bump = (id: string) => sched.set(id, (sched.get(id) ?? 0) + 1);
  for (const l of logs) if (ms(l.sentAt) >= MONTH_START) bump(String(l.senderId));
  for (const e of scheduled) if (e.status === "scheduled" || e.status === "sending") bump(String(e.senderId));

  const out: MailRecipient[] = [];
  const seen = new Set<string>();
  for (const u of users) {
    const email = String(u.email ?? "").trim().toLowerCase();
    if (!email || u.approved === false || u.rejected === true) continue;
    const admin = TEAM_ADMINS.find((a) => a.email === email);
    if (!everyone && u.role === "hr") continue;
    if (!everyone && u.role === "admin" && !admin) continue;
    seen.add(email);
    out.push({
      id: u.id,
      name: admin?.name ?? String(u.name ?? ""),
      email,
      role: u.role === "admin" ? "admin" : u.role === "hr" ? "hr" : "member",
      position: String(u.position ?? "") || admin?.fallbackPosition || (u.role === "hr" ? "HR" : ""),
      logged: logged.get(u.id) ?? 0,
      scheduled: sched.get(u.id) ?? 0,
    });
  }
  for (const a of TEAM_ADMINS) {
    if (seen.has(a.email)) continue;
    out.push({ id: `admin:${a.email}`, name: a.name, email: a.email, role: "admin", position: a.fallbackPosition, logged: 0, scheduled: 0 });
  }
  const rank = { admin: 0, hr: 1, member: 2 } as const;
  return out.sort((x, y) => (x.role === y.role ? x.name.localeCompare(y.name) : rank[x.role] - rank[y.role]));
}

// ---- saved edits to the wording ----------------------------------------------

export type Overrides = Partial<Record<string, MailContent>>;
export type Saved = { overrides: Overrides; custom: CustomMail[] };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Wording the team edited, and the mails they added by hand. */
export async function loadSaved(token: string): Promise<Saved> {
  const res = await fetch(`${API}/settings/teamMail`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return { overrides: {}, custom: [] };
  const f = ((await res.json()) as { fields?: Record<string, FsValue> }).fields ?? {};
  const overrides: Overrides = {};
  const custom: CustomMail[] = [];
  try {
    const raw = JSON.parse(String(fromFs(f.templates) ?? "{}")) as Record<string, Partial<MailContent>>;
    for (const [id, o] of Object.entries(raw)) {
      if (!o || typeof o !== "object") continue;
      const base = MAIL_DEFS.find((d) => d.id === id)?.defaults;
      overrides[id] = { ...(base ?? { subject: "", heading: "", body: "", button: "" }), ...Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === "string")) } as MailContent;
    }
  } catch {}
  try {
    const raw = JSON.parse(String(fromFs(f.custom) ?? "[]")) as CustomMail[];
    for (const c of raw) if (c && typeof c.id === "string" && c.content) custom.push(c);
  } catch {}
  return { overrides, custom };
}

export async function saveSaved(token: string, s: Saved) {
  const res = await fetch(`${API}/settings/teamMail?updateMask.fieldPaths=templates&updateMask.fieldPaths=custom&updateMask.fieldPaths=updatedAt`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: fieldsOf({ templates: JSON.stringify(s.overrides), custom: JSON.stringify(s.custom), updatedAt: new Date() }) }),
  });
  if (!res.ok) throw new Error(`Couldn't save (${res.status})`);
}

export function cleanContent(c: Partial<MailContent> | undefined): MailContent | null {
  const next = { subject: str(c?.subject, 200), heading: str(c?.heading, 120), body: str(c?.body, 3000), button: str(c?.button, 60) };
  return next.subject && next.heading && next.body && next.button ? next : null;
}

export function cleanCustom(c: Partial<CustomMail> | undefined, id: string): CustomMail | string {
  const title = str(c?.title, 40);
  const content = cleanContent(c?.content);
  if (!title) return "Give the email a name.";
  if (!content) return "Subject, title, text and button can't be empty.";
  const link = str(c?.link, 300);
  if (link && !(link.startsWith("/") || /^https?:\/\/\S+$/i.test(link))) return "The button link must be a page on the site or start with https://";
  return {
    id,
    title,
    tone: c?.tone === "warn" || c?.tone === "urgent" ? c.tone : "info",
    audience: c?.audience === "all" ? "all" : "everyone",
    content,
    link: link || "/app",
    detailLabel: str(c?.detailLabel, 30),
  };
}

export async function recentLogs(token: string) {
  const res = await fetch(`${API}:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "teamMailLogs" }], orderBy: [{ field: { fieldPath: "at" }, direction: "DESCENDING" }], limit: 8 } }),
  });
  if (!res.ok) return [];
  return ((await res.json()) as { document?: { name: string; fields: Record<string, FsValue> } }[])
    .map((r) => r.document)
    .filter((d): d is { name: string; fields: Record<string, FsValue> } => !!d)
    .map((d) => {
      const f = Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, fromFs(v)])) as Record<string, unknown>;
      return {
        id: d.name.split("/").pop()!,
        kind: String(f.kind ?? ""),
        senderName: String(f.senderName ?? ""),
        count: Number(f.count ?? 0),
        failed: Number(f.failed ?? 0),
        at: typeof f.at === "string" ? f.at : "",
      };
    });
}

export async function writeLog(token: string, data: Record<string, unknown>) {
  await fetch(`${API}/teamMailLogs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: fieldsOf(data) }),
  });
}

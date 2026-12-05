import { FB_PROJECT } from "@/lib/server/auth";
import { fieldsOf, fromFs, type FsValue } from "@/lib/server/gcp";
import { GROUP_OF, MONTH_START, PARTNER_GROUPS, addEvent, isRanked, scoreEvents, scoreOf, weekRange, type PointGroup } from "@/lib/scoring";
import type { HrMemberStats, HrRecord, HrWeek } from "@/lib/hr";
import type { Member, Sponsor } from "@/types";

// Builds the HR summary: counts and points per member, with no company names or contact details.
// Runs with the service account (cron and the HR refresh button) and writes hrStats/summary,
// which HR accounts can read even though they can't read sponsors or email logs.

const DB = `projects/${FB_PROJECT}/databases/(default)/documents`;
const API = `https://firestore.googleapis.com/v1/${DB}`;
export const WEEKS = 12;

type Doc = { name: string; fields: Record<string, FsValue> };

export async function all(token: string, collectionId: string, fields?: string[]) {
  const res = await fetch(`${API}:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      structuredQuery: { from: [{ collectionId }], ...(fields ? { select: { fields: fields.map((fieldPath) => ({ fieldPath })) } } : {}) },
    }),
  });
  if (!res.ok) throw new Error(`${collectionId} query failed (${res.status})`);
  return ((await res.json()) as { document?: Doc }[])
    .map((r) => r.document)
    .filter((d): d is Doc => !!d)
    .map(
      (d): Record<string, unknown> & { id: string } => ({
        ...Object.fromEntries(Object.entries(d.fields ?? {}).map(([k, v]) => [k, fromFs(v)])),
        id: d.name.split("/").pop()!,
      }),
    );
}

const ms = (v: unknown) => (typeof v === "string" ? Date.parse(v) || 0 : 0);

export async function buildHrStats(token: string, now = Date.now()) {
  const [users, sponsors, logs] = await Promise.all([
    all(token, "users", ["name", "role", "approved", "rejected", "color", "photoURL", "position"]),
    all(token, "sponsors", ["ownerId", "partnerType", "status", "refusal", "approved", "createdAt", "updatedAt", "statusHistory", "sharedFrom", "creditOnly"]),
    all(token, "emailLogs", ["senderId", "reply", "sentAt"]),
  ]);

  const weeks: HrWeek[] = Array.from({ length: WEEKS }, (_, i) => {
    const [s, e] = weekRange(i, now);
    return { start: new Date(s).toISOString(), end: new Date(e).toISOString() };
  });
  const ranges = weeks.map((w) => [Date.parse(w.start), Date.parse(w.end)] as const);

  const members = new Map<string, HrMemberStats>();
  for (const u of users) {
    const m = u as unknown as Member;
    if (!isRanked(m)) continue;
    members.set(u.id, {
      id: u.id,
      name: String(u.name ?? ""),
      color: String(u.color ?? ""),
      photoURL: typeof u.photoURL === "string" ? u.photoURL : "",
      position: String(u.position ?? ""),
      points: { collect: 0, deal: 0, refusal: 0, total: 0 },
      groups: Object.fromEntries(PARTNER_GROUPS.map((g) => [g, { logged: 0, deals: 0, refused: 0, points: 0 }])) as HrMemberStats["groups"],
      logged: 0,
      waiting: 0,
      contacted: 0,
      emails: { sent: 0, replied: 0, accepted: 0, refused: 0 },
      weekly: weeks.map(() => ({ collect: 0, deal: 0, refusal: 0, total: 0 })),
      lastActive: "",
    });
  }

  const touch = (m: HrMemberStats, at: number) => {
    if (at && at > ms(m.lastActive)) m.lastActive = new Date(at).toISOString();
  };

  for (const raw of sponsors) {
    const m = members.get(String(raw.ownerId ?? ""));
    if (!m) continue;
    const s = raw as unknown as Sponsor;
    const g: PointGroup = GROUP_OF[s.partnerType] ?? "Courses";
    const sc = scoreOf(s);
    // Everything counts for the current FR month only (from MONTH_START).
    const evs = scoreEvents(s);
    const newThisMonth = ms(s.createdAt) >= MONTH_START;
    const movedThisMonth = ms(s.updatedAt) >= MONTH_START;
    if (newThisMonth) {
      m.logged++;
      m.groups[g].logged++;
      if (!s.approved) m.waiting++;
    }
    if (movedThisMonth && s.status && s.status !== "not_contacted") m.contacted++;
    m.groups[g].points += sc.total;
    if (evs.some((e) => e.kind === "deal")) m.groups[g].deals++;
    if (s.status === "refused" && movedThisMonth) m.groups[g].refused++;
    m.points.collect += sc.collect;
    m.points.deal += sc.deal;
    m.points.refusal += sc.refusal;
    m.points.total += sc.total;
    for (const ev of evs) {
      const i = ranges.findIndex(([a, b]) => ev.at >= a && ev.at < b);
      if (i < 0) continue;
      addEvent(m.weekly[i], ev);
    }
    touch(m, ms(s.createdAt));
    for (const h of s.statusHistory ?? []) if (h.by === m.id) touch(m, ms(h.at));
  }

  for (const l of logs) {
    const m = members.get(String(l.senderId ?? ""));
    if (!m) continue;
    touch(m, ms(l.sentAt));
    if (ms(l.sentAt) < MONTH_START) continue;
    m.emails.sent++;
    const r = String(l.reply ?? "waiting");
    if (r !== "waiting") m.emails.replied++;
    if (r === "accepted") m.emails.accepted++;
    if (r === "refused") m.emails.refused++;
  }

  // The same sponsors, stripped to what the overview charts need: no names, contacts or refusal text.
  const records: HrRecord[] = sponsors
    .filter((raw) => members.has(String(raw.ownerId ?? "")) && raw.creditOnly !== true)
    .map((raw) => {
      const s = raw as unknown as Sponsor;
      return {
        id: String(raw.id),
        ownerId: s.ownerId,
        ownerName: members.get(s.ownerId)?.name ?? "",
        partnerType: s.partnerType,
        status: s.status,
        approved: !!s.approved,
        createdAt: typeof s.createdAt === "string" ? s.createdAt : "",
        updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : "",
        statusHistory: (s.statusHistory ?? []).map((h) => ({ status: h.status, at: typeof h.at === "string" ? h.at : "" })),
        refusalCategory: s.status === "refused" ? (s.refusal?.category ?? "") : "",
      };
    });

  return { updatedAt: new Date(now).toISOString(), monthStart: new Date(MONTH_START).toISOString(), weeks, members: [...members.values()], records };
}

/** Rebuilds and saves hrStats/summary. */
export async function saveHrStats(token: string) {
  const { records, ...stats } = await buildHrStats(token);
  const save = (doc: string, data: Record<string, unknown>) =>
    fetch(`${API}/hrStats/${doc}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fields: fieldsOf(data) }),
    });
  const [a, b] = await Promise.all([
    save("summary", { ...stats, updatedAt: new Date(stats.updatedAt) }),
    save("records", { items: records, updatedAt: new Date(stats.updatedAt) }),
  ]);
  if (!a.ok || !b.ok) throw new Error(`Saving HR stats failed (${a.status}/${b.status})`);
  return stats;
}

/** When the saved summary was last built (0 if never). */
export async function hrStatsAge(token: string) {
  const res = await fetch(`${API}/hrStats/summary?mask.fieldPaths=updatedAt`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return 0;
  const d = (await res.json()) as Doc;
  return ms(fromFs(d.fields?.updatedAt));
}

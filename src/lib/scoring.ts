import type { Member, PartnerType, Sponsor } from "@/types";

/** The four point groups. Old types map into them (Logistics → Catering & Materials, Technical → Courses & Technical). */
export type PointGroup = "Fund" | "Catering" | "Host" | "Courses";

export const GROUP_OF: Record<PartnerType, PointGroup> = {
  Fund: "Fund",
  Catering: "Catering",
  Logistics: "Catering",
  Host: "Host",
  Courses: "Courses",
  Technical: "Courses",
};

export const GROUP_LABEL: Record<PointGroup, string> = {
  Fund: "Fund",
  Catering: "Catering & Materials",
  Host: "Host",
  Courses: "Courses & Technical",
};

/** Points for logging new data (once the entry counts, i.e. it isn't waiting as a possible duplicate). */
export const COLLECT_POINTS: Record<PointGroup, number> = { Fund: 5, Catering: 3, Host: 2, Courses: 1 };
/** Extra points for closing a deal (on top of the data points). */
export const DEAL_POINTS: Record<PointGroup, number> = { Fund: 15, Catering: 13, Host: 12, Courses: 10 };
/** For a refusal logged with a reason. */
export const REFUSAL_POINTS = 3;

export type ScoreParts = { collect: number; deal: number; refusal: number; total: number };

const isDeal = (s: Sponsor) => s.status === "accepted" || s.status === "closed";
const isReasonedRefusal = (s: Sponsor) => s.status === "refused" && !!s.refusal?.category;

export function scoreOf(s: Sponsor): ScoreParts {
  const g = GROUP_OF[s.partnerType] ?? "Courses";
  const collect = s.approved ? COLLECT_POINTS[g] : 0;
  const deal = isDeal(s) ? DEAL_POINTS[g] : 0;
  const refusal = isReasonedRefusal(s) ? REFUSAL_POINTS : 0;
  return { collect, deal, refusal, total: collect + deal + refusal };
}

export function sumScores(list: Sponsor[]): ScoreParts {
  return list.reduce<ScoreParts>(
    (a, s) => {
      const p = scoreOf(s);
      return { collect: a.collect + p.collect, deal: a.deal + p.deal, refusal: a.refusal + p.refusal, total: a.total + p.total };
    },
    { collect: 0, deal: 0, refusal: 0, total: 0 },
  );
}

/** Admins aren't rated and don't appear on the leaderboard. */
export function isRanked(m: Pick<Member, "role" | "approved" | "rejected">) {
  return m.role !== "admin" && m.approved !== false && !m.rejected;
}

// ---- weekly points --------------------------------------------------------

type HistoryItem = { status: string; at?: unknown };

function toMs(v: unknown): number | null {
  if (!v) return null;
  if (typeof v === "string") return Date.parse(v) || null;
  if (typeof v === "number") return v;
  const t = v as { toMillis?: () => number; seconds?: number };
  if (typeof t.toMillis === "function") return t.toMillis();
  if (typeof t.seconds === "number") return t.seconds * 1000;
  return null;
}

/** When each kind of point was earned, so points can be counted per week. */
export function scoreEvents(s: Sponsor): { at: number; kind: keyof Omit<ScoreParts, "total">; points: number }[] {
  const p = scoreOf(s);
  const history = ((s as Sponsor & { statusHistory?: HistoryItem[] }).statusHistory ?? []).map((h) => ({
    status: h.status,
    at: toMs(h.at),
  }));
  const created = toMs(s.createdAt) ?? toMs(s.updatedAt) ?? Date.now();
  const lastAt = (statuses: string[]) =>
    history.filter((h) => statuses.includes(h.status) && h.at).reduce<number | null>((m, h) => Math.max(m ?? 0, h.at!), null) ??
    toMs(s.updatedAt) ??
    created;
  const out: { at: number; kind: "collect" | "deal" | "refusal"; points: number }[] = [];
  if (p.collect) out.push({ at: created, kind: "collect", points: p.collect });
  if (p.deal) out.push({ at: lastAt(["accepted", "closed"]), kind: "deal", points: p.deal });
  if (p.refusal) out.push({ at: lastAt(["refused"]), kind: "refusal", points: p.refusal });
  return out;
}

/** Weeks run Saturday 00:00 → Friday 23:59, Cairo time. Returns [start, end) in ms. */
export function weekRange(offsetWeeks = 0, now = Date.now()): [number, number] {
  const cairo = new Date(new Date(now).toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const shift = now - cairo.getTime(); // Cairo wall-clock → UTC ms
  const daysSinceSat = (cairo.getDay() + 1) % 7;
  const start = new Date(cairo);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - daysSinceSat - 7 * offsetWeeks);
  const s = start.getTime() + shift;
  return [s, s + 7 * 24 * 3600 * 1000];
}

export type Rating = { memberId: string; points: ScoreParts; stars: number; bonus: boolean };

/**
 * Rates everyone out of 5 in proportion to the week's leader (the leader always gets 5).
 * If the leader is 25%+ ahead of #2, they also get a +1 bonus.
 */
export function rateWeek(byMember: Map<string, ScoreParts>): Rating[] {
  const rows = [...byMember].map(([memberId, points]) => ({ memberId, points }));
  rows.sort((a, b) => b.points.total - a.points.total);
  const top = rows[0]?.points.total ?? 0;
  const second = rows[1]?.points.total ?? 0;
  const bonus = top > 0 && top - second >= 0.25 * top;
  return rows.map((r, i) => ({
    ...r,
    stars: top > 0 ? Math.round((5 * r.points.total * 10) / top) / 10 : 0,
    bonus: i === 0 && bonus,
  }));
}

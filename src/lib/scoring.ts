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

export const PARTNER_GROUPS: PointGroup[] = ["Fund", "Catering", "Host", "Courses"];

export function typeLabel(type: PartnerType): string {
  return GROUP_LABEL[GROUP_OF[type] ?? "Courses"];
}

/** Points for logging new data (once the entry counts, i.e. it isn't waiting as a possible duplicate). */
export const COLLECT_POINTS: Record<PointGroup, number> = { Fund: 5, Catering: 3, Host: 2, Courses: 1 };
/** Extra points for closing a deal (on top of the data points). */
export const DEAL_POINTS: Record<PointGroup, number> = { Fund: 15, Catering: 13, Host: 12, Courses: 10 };
/** For a refusal logged with a reason. */
export const REFUSAL_POINTS = 3;

/** One point less for a company someone else already logged: 5 → 4, 3 → 2, 2 → 1, 1 stays 1. */
export const halfPoints = (n: number) => Math.max(1, n - 1);

/** Data points this entry gives: full, or half when it's a second find of a company already on the site. */
export function collectPointsFor(type: PartnerType, shared: boolean) {
  const full = COLLECT_POINTS[GROUP_OF[type] ?? "Courses"];
  return shared ? halfPoints(full) : full;
}

/** `companies` counts companies logged (each logged entry is one, half-point ones included). */
export type ScoreParts = { collect: number; deal: number; refusal: number; total: number; companies?: number };

export function formatScoreBreakdown(p: ScoreParts): string {
  const parts: string[] = [];
  if (p.collect) parts.push(`${p.collect} data`);
  if (p.deal) parts.push(`${p.deal} deal`);
  if (p.refusal) parts.push(`${p.refusal} refusal`);
  return parts.length ? parts.join(" · ") : "0 pts";
}

const isDeal = (s: Sponsor) => s.status === "accepted" || s.status === "closed";
const isReasonedRefusal = (s: Sponsor) => s.status === "refused" && !!s.refusal?.category;

/**
 * The current month starts Wednesday 2 Dec 2026, 22:00 (10 PM) Cairo time. Points only count for actions at or after it
 * (a company logged before then gives no data points, but closing it as a deal afterwards still counts).
 * To start a new month, change this date.
 */
export const MONTH_START = Date.parse("2026-12-02T22:00:00+02:00");

/** Points taken off for logging the same company twice. */
export const REPEAT_PENALTY = -1;

function rawScore(s: Sponsor): ScoreParts {
  if (s.penalty) return { collect: REPEAT_PENALTY, deal: 0, refusal: 0, total: REPEAT_PENALTY };
  if (typeof s.adjustment === "number") return { collect: s.adjustment, deal: 0, refusal: 0, total: s.adjustment };
  const g = GROUP_OF[s.partnerType] ?? "Courses";
  const collect = s.approved ? (s.sharedFrom ? halfPoints(COLLECT_POINTS[g]) : COLLECT_POINTS[g]) : 0;
  const deal = isDeal(s) ? DEAL_POINTS[g] : 0;
  const refusal = isReasonedRefusal(s) ? REFUSAL_POINTS : 0;
  return { collect, deal, refusal, total: collect + deal + refusal };
}

/** Points this sponsor earned in the current month. */
export function scoreOf(s: Sponsor): ScoreParts {
  const p: ScoreParts = { collect: 0, deal: 0, refusal: 0, total: 0, companies: 0 };
  for (const ev of scoreEvents(s)) addEvent(p, ev);
  return p;
}

/** Adds one point event to a running total, counting the company when it's the data event. */
export function addEvent(p: ScoreParts, ev: { kind: "collect" | "deal" | "refusal"; points: number; adjust?: boolean }) {
  p[ev.kind] += ev.points;
  p.total += ev.points;
  if (ev.kind === "collect" && ev.points > 0 && !ev.adjust) p.companies = (p.companies ?? 0) + 1;
}

export function sumScores(list: Sponsor[]): ScoreParts {
  return list.reduce<ScoreParts>(
    (a, s) => {
      const p = scoreOf(s);
      return { collect: a.collect + p.collect, deal: a.deal + p.deal, refusal: a.refusal + p.refusal, total: a.total + p.total, companies: (a.companies ?? 0) + (p.companies ?? 0) };
    },
    { collect: 0, deal: 0, refusal: 0, total: 0, companies: 0 },
  );
}

/** Admins and HR aren't rated and don't appear on the leaderboard. */
export function isRanked(m: Pick<Member, "role" | "approved" | "rejected">) {
  return m.role !== "admin" && m.role !== "hr" && m.approved !== false && !m.rejected;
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
export function scoreEvents(s: Sponsor): { at: number; kind: "collect" | "deal" | "refusal"; points: number; adjust?: boolean }[] {
  const p = rawScore(s);
  const history = ((s as Sponsor & { statusHistory?: HistoryItem[] }).statusHistory ?? []).map((h) => ({
    status: h.status,
    at: toMs(h.at),
  }));
  const created = toMs(s.createdAt) ?? toMs(s.updatedAt) ?? Date.now();
  const lastAt = (statuses: string[]) =>
    history.filter((h) => statuses.includes(h.status) && h.at).reduce<number | null>((m, h) => Math.max(m ?? 0, h.at!), null) ??
    toMs(s.updatedAt) ??
    created;
  const out: { at: number; kind: "collect" | "deal" | "refusal"; points: number; adjust?: boolean }[] = [];
  if (p.collect) out.push({ at: created, kind: "collect", points: p.collect, ...(typeof s.adjustment === "number" ? { adjust: true } : {}) });
  if (p.deal) out.push({ at: lastAt(["accepted", "closed"]), kind: "deal", points: p.deal });
  if (p.refusal) out.push({ at: lastAt(["refused"]), kind: "refusal", points: p.refusal });
  return out.filter((e) => e.at >= MONTH_START);
}

const CAIRO_TZ = "Africa/Cairo";
const WEEKDAY_NUM: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function cairoParts(ms: number) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(ms)) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    weekday: WEEKDAY_NUM[map.weekday] ?? 0,
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

function cairoMidnightUtc(year: number, month: number, day: number): number {
  let guess = Date.UTC(year, month - 1, day, 0, 0, 0, 0) - 2 * 3600 * 1000;
  for (let i = 0; i < 3; i++) {
    const p = cairoParts(guess);
    const desired = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
    const actual = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const diff = desired - actual;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

/** Weeks run Saturday 00:00 → Friday 23:59, Cairo time. Returns [start, end) in ms. */
export function weekRange(offsetWeeks = 0, now = Date.now()): [number, number] {
  const cur = cairoParts(now);
  const daysSinceSat = (cur.weekday + 1) % 7;
  const satRef = new Date(Date.UTC(cur.year, cur.month - 1, cur.day - daysSinceSat - 7 * offsetWeeks));
  const start = cairoMidnightUtc(satRef.getUTCFullYear(), satRef.getUTCMonth() + 1, satRef.getUTCDate());
  const endRef = new Date(Date.UTC(satRef.getUTCFullYear(), satRef.getUTCMonth(), satRef.getUTCDate() + 7));
  const end = cairoMidnightUtc(endRef.getUTCFullYear(), endRef.getUTCMonth() + 1, endRef.getUTCDate());
  return [start, end];
}

export function formatWeekRange(startMs: number, endMs: number, now = startMs): string {
  const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: CAIRO_TZ, day: "numeric" });
  const monFmt = new Intl.DateTimeFormat("en-GB", { timeZone: CAIRO_TZ, month: "short" });
  const yrFmt = new Intl.DateTimeFormat("en-GB", { timeZone: CAIRO_TZ, year: "numeric" });
  const last = endMs - 1;
  const sd = dayFmt.format(startMs);
  const ed = dayFmt.format(last);
  const sm = monFmt.format(startMs);
  const em = monFmt.format(last);
  const sy = yrFmt.format(startMs);
  const ey = yrFmt.format(last);
  const cy = yrFmt.format(now);
  if (sy !== ey) return `${sd} ${sm} ${sy} – ${ed} ${em} ${ey}`;
  const yrSuffix = sy !== cy ? ` ${sy}` : "";
  if (sm === em) return `${sd}–${ed} ${sm}${yrSuffix}`;
  return `${sd} ${sm} – ${ed} ${em}${yrSuffix}`;
}

/** Companies a member should log each week. Reaching it is 5 stars. */
export const WEEK_TARGET = 25;
/** Every this many companies past the target adds one bonus point. */
export const BONUS_EVERY = 10;

export type Rating = { memberId: string; points: ScoreParts; stars: number; bonus: number };

/**
 * Rates everyone against a fixed target, not against each other: `target` companies is 5 stars, fewer is in
 * proportion (20 of 25 is 4). Every BONUS_EVERY companies past the target adds +1 bonus. One person's big week
 * never lowers anyone else's rating. Sorted by points, highest first.
 */
export function rateWeek(byMember: Map<string, ScoreParts>, target = WEEK_TARGET): Rating[] {
  const rows = [...byMember].map(([memberId, points]) => ({ memberId, points }));
  rows.sort((a, b) => b.points.total - a.points.total || (b.points.companies ?? 0) - (a.points.companies ?? 0));
  const bonusEvery = BONUS_EVERY * (target / WEEK_TARGET);
  return rows.map((r) => {
    const n = r.points.companies ?? 0;
    return {
      ...r,
      stars: target > 0 ? Math.min(5, Math.round((50 * n) / target) / 10) : 0,
      bonus: n > target ? Math.floor((n - target) / bonusEvery) : 0,
    };
  });
}

// ---- explaining points, line by line ----------------------------------------

export type PointLine = {
  sponsorId: string;
  /** what this line is, in plain words */
  what: string;
  company: string;
  type: string;
  at: number;
  points: number;
  /** false: shown for checking, but gives nothing (the reason is in `note`) */
  counts: boolean;
  note: string;
};

/**
 * Every point a member's entries give, one line each, plus entries that give nothing and why.
 * The counted lines add up to exactly what sumScores() gives, so a total can be checked by hand.
 */
export function explainPoints(list: Sponsor[]): PointLine[] {
  const out: PointLine[] = [];
  for (const s of list) {
    const p = rawScore(s);
    const g = GROUP_OF[s.partnerType] ?? "Courses";
    const created = toMs(s.createdAt) ?? toMs(s.updatedAt) ?? Date.now();
    const events = scoreEvents(s);
    const base = { sponsorId: s.id, company: s.name, type: s.penalty || typeof s.adjustment === "number" ? "" : GROUP_LABEL[g] ?? g };
    const label = s.penalty
      ? "Repeat penalty"
      : typeof s.adjustment === "number"
        ? "Manual change"
        : s.creditOnly
          ? "Same company found again (points only)"
          : s.sharedFrom
            ? "Same company found again"
            : "New company";
    if (p.collect) {
      const ev = events.find((e) => e.kind === "collect");
      out.push({ ...base, what: label, at: created, points: p.collect, counts: !!ev, note: ev ? (s.sharedFrom ? "one point less than new" : "") : "before this month started" });
    } else if (!s.penalty && typeof s.adjustment !== "number") {
      out.push({ ...base, what: label, at: created, points: 0, counts: false, note: s.approved ? "no points for this type" : "not approved" });
    }
    for (const kind of ["deal", "refusal"] as const) {
      if (!p[kind]) continue;
      const ev = events.find((e) => e.kind === kind);
      out.push({
        ...base,
        what: kind === "deal" ? "Deal closed" : "Refusal with reason",
        at: ev?.at ?? created,
        points: p[kind],
        counts: !!ev,
        note: ev ? "" : "before this month started",
      });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

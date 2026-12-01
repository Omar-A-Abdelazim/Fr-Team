import type { PointGroup, ScoreParts } from "@/lib/scoring";

// Shape of hrStats/summary: counts and points only, never company names or contact details.

export type HrWeek = { start: string; end: string };

export type HrMemberStats = {
  id: string;
  name: string;
  color: string;
  photoURL: string;
  position: string;
  points: ScoreParts;
  groups: Record<PointGroup, { logged: number; deals: number; refused: number; points: number }>;
  /** sponsors logged, waiting for an admin, and contacted at least once */
  logged: number;
  waiting: number;
  contacted: number;
  emails: { sent: number; replied: number; accepted: number; refused: number };
  /** points per week, same order as HrStats.weeks (index 0 = this week) */
  weekly: ScoreParts[];
  /** last time they logged, updated a status, or sent an email ("" if never) */
  lastActive: string;
};

/** One sponsor without anything that identifies the company (for HR's overview). */
export type HrRecord = {
  id: string;
  ownerId: string;
  ownerName: string;
  partnerType: string;
  status: string;
  approved: boolean;
  createdAt: string;
  updatedAt: string;
  statusHistory: { status: string; at: string }[];
  refusalCategory: string;
};

export type HrStats = { updatedAt: string; weeks: HrWeek[]; members: HrMemberStats[] };

export type HrNote = { id: string; memberId: string; text: string; authorId: string; authorName: string; createdAt: string };

export const INACTIVE_DAYS = 7;

/** Admins who can open the HR view. Keep in sync with hrViewer() in firestore.rules. */
export const HR_VIEW_ADMINS = [
  "omarahmedabdelazim2005@gmail.com",
  "basmala.a.attia@gmail.com",
  "shahdelhosiny21@gmail.com",
  "saraata002@gmail.com",
  "nadaalsaied21@gmail.com",
];

/** HR accounts, plus the listed admins. */
export function canViewHr(p?: { role?: string; email?: string | null } | null) {
  if (!p) return false;
  if (p.role === "hr") return true;
  return p.role === "admin" && HR_VIEW_ADMINS.includes((p.email ?? "").trim().toLowerCase());
}

export function daysSince(iso: string, now: number) {
  const t = Date.parse(iso);
  return t ? Math.floor((now - t) / 86_400_000) : Infinity;
}

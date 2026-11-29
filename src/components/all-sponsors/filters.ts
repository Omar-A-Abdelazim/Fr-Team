import { GROUP_OF, scoreOf, type PointGroup } from "@/lib/scoring";
import type { Sponsor, SponsorStatus } from "@/types";

export const WAITING: SponsorStatus[] = ["not_contacted", "contacted", "no_reply", "replied", "follow_up"];
export const AGREED: SponsorStatus[] = ["accepted", "closed"];
export const SAID_NO: SponsorStatus[] = ["refused"];

export type Research = "all" | "ready" | "pending";
export type Sort = "updated" | "name" | "points" | "member";

export type Filters = {
  q: string;
  member: string;
  type: PointGroup | "";
  status: SponsorStatus[];
  research: Research;
  dupes: boolean;
  sort: Sort;
};

export const SORTS: { key: Sort; label: string }[] = [
  { key: "updated", label: "Last updated" },
  { key: "name", label: "Name A–Z" },
  { key: "points", label: "Points" },
  { key: "member", label: "Member" },
];

export const isDupe = (s: Sponsor) => !!s.duplicateFlag && !s.reviewed;
export const hasResearch = (s: Sponsor) => !!s.aiBrief?.trim();

export function applyFilters(list: Sponsor[], f: Filters): Sponsor[] {
  const q = f.q.trim().toLowerCase();
  const out = list.filter((s) => {
    if (f.member && s.ownerId !== f.member) return false;
    if (f.type && GROUP_OF[s.partnerType] !== f.type) return false;
    if (f.status.length && !f.status.includes(s.status)) return false;
    if (f.research === "ready" && !hasResearch(s)) return false;
    if (f.research === "pending" && hasResearch(s)) return false;
    if (f.dupes && !isDupe(s)) return false;
    if (q && ![s.name, s.email, s.phone, s.website, s.painPoint ?? ""].some((v) => v.toLowerCase().includes(q))) return false;
    return true;
  });
  const cmp: Record<Sort, (a: Sponsor, b: Sponsor) => number> = {
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    points: (a, b) => scoreOf(b).total - scoreOf(a).total || a.name.localeCompare(b.name),
    member: (a, b) => a.ownerName.localeCompare(b.ownerName, undefined, { sensitivity: "base" }) || a.name.localeCompare(b.name),
  };
  return out.sort(cmp[f.sort]);
}

const csvCell = (v: string | number) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: { s: Sponsor; group: string; refusal: string; points: number }[]): string {
  const head = ["Company", "Type", "Member", "Status", "Refusal reason", "Pain point", "Email", "Phone", "Website", "Facebook", "Instagram", "LinkedIn", "Points", "Updated"];
  const lines = rows.map(({ s, group, refusal, points }) =>
    [s.name, group, s.ownerName, s.status, refusal, s.painPoint ?? "", s.email, s.phone, s.website, s.facebook, s.instagram, s.linkedin, points, s.updatedAt].map(csvCell).join(","),
  );
  return "﻿" + [head.join(","), ...lines].join("\r\n");
}

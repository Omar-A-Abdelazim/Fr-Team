// Data check: the four people who clean up logged companies. Every company is assigned to one of them for good
// (by its id), so the split stays the same as new companies come in. Anyone of the four can still help on another's list.

export type ReviewerKey = "omar" | "basmala" | "shehab" | "taher";

export const REVIEWERS: { key: ReviewerKey; name: string; email?: string; match: RegExp }[] = [
  { key: "omar", name: "Omar", email: "omarahmedabdelazim2005@gmail.com", match: /^$/ },
  { key: "basmala", name: "Basmala", email: "basmala.a.attia@gmail.com", match: /^$/ },
  { key: "shehab", name: "Shehab", email: "shehabzekralla@gmail.com", match: /^$/ },
  { key: "taher", name: "Taher", email: "mohamedtaherzidan562@gmail.com", match: /^$/ },
];

/** Only Omar sees what the others deleted, so he can check behind them. */
export const DELETION_REVIEWER: ReviewerKey = "omar";

/** Which of the four this account is, if any. */
export function reviewerOf(p: { email?: string | null; name?: string | null; role?: string | null } | null | undefined): ReviewerKey | null {
  if (!p || p.role === "hr") return null;
  const email = (p.email ?? "").trim().toLowerCase();
  const byEmail = REVIEWERS.find((r) => r.email && r.email === email);
  if (byEmail) return byEmail.key;
  const name = (p.name ?? "").trim();
  return REVIEWERS.find((r) => !r.email && r.match.test(name))?.key ?? null;
}

/** Stable owner of a company in the split. */
export function assignedTo(id: string): ReviewerKey {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return REVIEWERS[h % REVIEWERS.length].key;
}

export const reviewerName = (k: ReviewerKey) => REVIEWERS.find((r) => r.key === k)?.name ?? k;

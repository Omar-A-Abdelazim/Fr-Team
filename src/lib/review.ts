// Data check: the five people who clean up logged companies. New companies are dealt out in turn, oldest first
// (Omar, Basmala, Shehab, Taher, Nada, then again), always to whoever has the fewest still to check, so new work
// is shared evenly no matter how much each person already finished.
// Once dealt, a company keeps its checker (saved on it), so deleting one never reshuffles the others.

export type ReviewerKey = "omar" | "basmala" | "shehab" | "taher" | "nada";

export const REVIEWERS: { key: ReviewerKey; name: string; email?: string; match: RegExp }[] = [
  { key: "omar", name: "Omar", email: "omarahmedabdelazim2005@gmail.com", match: /^$/ },
  { key: "basmala", name: "Basmala", email: "basmala.a.attia@gmail.com", match: /^$/ },
  { key: "shehab", name: "Shehab", email: "shehabzekralla@gmail.com", match: /^$/ },
  { key: "taher", name: "Taher", email: "mohamedtaherzidan562@gmail.com", match: /^$/ },
  { key: "nada", name: "Nada", email: "nadaalsaied21@gmail.com", match: /^$/ },
];

/** Only Omar sees what the others deleted, so he can check behind them. */
export const DELETION_REVIEWER: ReviewerKey = "omar";

/** Which of the five this account is, if any. */
export function reviewerOf(p: { email?: string | null; name?: string | null; role?: string | null } | null | undefined): ReviewerKey | null {
  if (!p || p.role === "hr") return null;
  const email = (p.email ?? "").trim().toLowerCase();
  const byEmail = REVIEWERS.find((r) => r.email && r.email === email);
  if (byEmail) return byEmail.key;
  const name = (p.name ?? "").trim();
  return REVIEWERS.find((r) => !r.email && r.match.test(name))?.key ?? null;
}

const KEYS = new Set<string>(REVIEWERS.map((r) => r.key));

/** Who checks each company: the saved checker, or the next in turn for companies not dealt out yet. */
export function splitAmong(list: { id: string; createdAt?: string | null; reviewer?: string | null; checkedBy?: string | null }[]) {
  const out = new Map<string, ReviewerKey>();
  const count = Object.fromEntries(REVIEWERS.map((r) => [r.key, 0])) as Record<ReviewerKey, number>;
  const fresh: typeof list = [];
  for (const s of list) {
    if (s.reviewer && KEYS.has(s.reviewer)) {
      out.set(s.id, s.reviewer as ReviewerKey);
      // only what's still waiting counts, so finished lists don't hold anyone back from new work
      if (!s.checkedBy) count[s.reviewer as ReviewerKey]++;
    } else fresh.push(s);
  }
  fresh.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.id.localeCompare(b.id));
  for (const s of fresh) {
    const next = REVIEWERS.reduce((m, r) => (count[r.key] < count[m.key] ? r : m), REVIEWERS[0]).key;
    out.set(s.id, next);
    count[next]++;
  }
  return out;
}

export const reviewerName = (k: ReviewerKey) => REVIEWERS.find((r) => r.key === k)?.name ?? k;

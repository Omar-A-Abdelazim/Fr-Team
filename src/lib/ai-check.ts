// Data check help: quick rules that run in the browser, plus the AI's opinion saved on each company
// (aiCheck, aiCheckFor, aiCheckAt). The AI's opinion is only a hint for the checkers: it never deletes,
// blocks or changes points. It only shows while the company's details are the ones it looked at.

export type AiIssue = { field: string; note: string };
export type AiCheck = { verdict: "ok" | "check"; issues: AiIssue[] };

type Checked = {
  name?: string;
  partnerType?: string;
  events?: string[];
  website?: string;
  email?: string;
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  description?: string;
};

/** Bump when the AI's instructions change, so older opinions are redone. */
export const AI_CHECK_VERSION = 2;

/** Notes about looks, not about whether the data is right or the company fits. Never shown. */
const COSMETIC =
  /tracking|utm|igsh|fbclid|query (string|param)|parameter|contact( person)?('s)? name|capitali[sz]|upper ?case|lower ?case|formatting|typo|spell|punctuat|trailing slash|www\.|https?:\/\/ (prefix|missing)|shortened|clean(ed)? up|should be cleaned|personal (gmail|email)|gmail address/i;

export function isCosmetic(note: string) {
  return COSMETIC.test(note);
}

/** A short fingerprint of the details the AI reads, so an old opinion hides once someone edits them. */
export function aiCheckKey(s: Checked) {
  const raw = [String(AI_CHECK_VERSION), s.name, s.partnerType, (s.events ?? []).join(","), s.website, s.email, s.facebook, s.instagram, s.linkedin, s.description]
    .map((v) => (v ?? "").trim())
    .join("|");
  let h = 5381;
  for (let i = 0; i < raw.length; i++) h = ((h << 5) + h + raw.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function parseAiCheck(raw: unknown): AiCheck | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<AiCheck>;
    const issues = Array.isArray(v.issues)
      ? v.issues
          .filter((i): i is AiIssue => !!i && typeof i.note === "string" && i.note.trim().length > 0)
          .map((i) => ({ field: String(i.field ?? ""), note: i.note.trim().slice(0, 200) }))
          .filter((i) => !isCosmetic(i.note))
          .slice(0, 3)
      : [];
    return { verdict: issues.length ? "check" : "ok", issues };
  } catch {
    return null;
  }
}

/** The saved opinion, only if it was made for the details the company has now. */
export function currentAiCheck(s: Checked & { aiCheck?: string | null; aiCheckFor?: string | null }) {
  if (!s.aiCheck || s.aiCheckFor !== aiCheckKey(s)) return null;
  return parseAiCheck(s.aiCheck);
}

/** Link problems that need no AI: groups, personal profiles, posts and share links instead of the company's own page. */
export function linkIssues(s: Checked): AiIssue[] {
  const out: AiIssue[] = [];
  const fb = (s.facebook ?? "").trim().toLowerCase();
  const li = (s.linkedin ?? "").trim().toLowerCase();
  const ig = (s.instagram ?? "").trim().toLowerCase();
  if (/facebook\.com\/groups\//.test(fb)) out.push({ field: "facebook", note: "The Facebook link is a group, not the company's page." });
  else if (/facebook\.com\/(share|.*\/posts\/|permalink|story\.php|photo|reel|watch)/.test(fb)) out.push({ field: "facebook", note: "The Facebook link points to a post or share link, not the company's page." });
  if (/linkedin\.com\/in\//.test(li)) out.push({ field: "linkedin", note: "The LinkedIn link is a person's profile, not the company's page." });
  else if (/linkedin\.com\/(posts|feed|pulse|groups)\//.test(li)) out.push({ field: "linkedin", note: "The LinkedIn link points to a post or group, not the company's page." });
  if (/instagram\.com\/(p|reel|reels|stories)\//.test(ig)) out.push({ field: "instagram", note: "The Instagram link points to a post, not the company's account." });
  return out;
}

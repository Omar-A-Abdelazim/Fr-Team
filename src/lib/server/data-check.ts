import { ask, parseJson, readWebsite } from "./ai";
import { fieldsOf, fromFs, serviceAccountReady, serviceToken, type FsValue } from "./gcp";
import { API } from "./review-server";
import { aiCheckKey, linkIssues, parseAiCheck, type AiCheck } from "@/lib/ai-check";

// The AI's opinion on a newly logged company, for the Data check page. Advisory only: it is saved on
// the company and shown to the checkers, and never deletes, blocks or changes points.

export type CheckInput = {
  name: string;
  partnerType: string;
  events: string[];
  website: string;
  email: string;
  contactName: string;
  facebook: string;
  instagram: string;
  linkedin: string;
  description: string;
};

const TYPE_MEANING: Record<string, string> = {
  Fund: "gives money (a cash sponsor)",
  Catering: "gives food, drinks or snacks",
  Logistics: "gives materials, printing, merchandise, transport or similar supplies",
  Host: "gives a venue or space to hold the event",
  Courses: "gives courses, training, workshops or learning vouchers",
  Technical: "gives tech products, services or equipment",
};

const EVENT_MEANING: Record<string, string> = {
  kids: "an event for children (school age), so offers must suit kids",
  upcoming: "the team's other upcoming events for university students",
};

export async function checkCompanyData(c: CheckInput, deadline: number): Promise<AiCheck | null> {
  const siteText = c.website ? await readWebsite(c.website, 3000) : "";
  const prompt = [
    "You help a university student team (IEEE MET student branch, Egypt) clean the list of companies they plan to ask for sponsorship.",
    "A team member just logged this company. Point out anything that looks wrong so a checker can fix it. Be brief and practical.",
    `Logged details: ${JSON.stringify({
      name: c.name,
      partnerType: `${c.partnerType} (this partner ${TYPE_MEANING[c.partnerType] ?? "type is unknown"})`,
      events: c.events.map((e) => EVENT_MEANING[e] ?? e),
      website: c.website,
      email: c.email,
      contactName: c.contactName,
      facebook: c.facebook,
      instagram: c.instagram,
      linkedin: c.linkedin,
      notes: c.description,
    })}`,
    siteText ? `Text from their website:\n${siteText}` : "",
    [
      "Team rules to check:",
      "1. Social links must be the company's own official page. A group, a person's own profile, a post or a share link is not allowed.",
      "2. The company must fit the partner type it was logged as (for example a programming academy logged as Catering doesn't fit).",
      "3. The company must fit the event it was logged for. For the kids event, the offer has to suit children: adult-only courses, adult products or anything unsuitable for kids don't fit.",
      "4. The website and email should belong to this company (a personal Gmail is fine for a small business, but say so if it looks like it belongs to someone else).",
      "5. The name should be a real company or organisation, not junk or a person's name only.",
    ].join("\n"),
    "Only report real problems you can see in the details. If something is fine or you can't tell, don't mention it. Don't invent facts.",
    'Return ONLY JSON: {"issues": [{"field": "name"|"partnerType"|"events"|"website"|"email"|"facebook"|"instagram"|"linkedin"|"other", "note": string}]}. Each note is one short English sentence a checker can act on. Use an empty list when everything looks right.',
  ]
    .filter(Boolean)
    .join("\n\n");
  const r = await ask(prompt, { timeoutMs: 30_000, deadline });
  if (!r.ok) return null;
  const out = parseJson<{ issues?: unknown }>(r.text);
  if (!out || !Array.isArray(out.issues)) return null;
  return parseAiCheck(JSON.stringify({ issues: out.issues }));
}

export function inputFromFields(f: Record<string, FsValue | undefined>): CheckInput {
  const g = (k: string) => {
    const v = fromFs(f[k]);
    return typeof v === "string" ? v : "";
  };
  const ev = fromFs(f.events);
  return {
    name: g("name"),
    partnerType: g("partnerType"),
    events: Array.isArray(ev) ? ev.filter((x): x is string => typeof x === "string") : [],
    website: g("website"),
    email: g("email"),
    contactName: g("contactName"),
    facebook: g("facebook"),
    instagram: g("instagram"),
    linkedin: g("linkedin"),
    description: g("description"),
  };
}

/**
 * Reads the company, asks the AI and saves its opinion with the service account.
 * Quiet on every failure: no opinion is saved and nothing is shown.
 */
export async function runDataCheck(id: string, deadline: number, token?: string): Promise<AiCheck | null> {
  try {
    if (!token && !serviceAccountReady()) return null;
    const t = token ?? (await serviceToken());
    const H = { Authorization: `Bearer ${t}`, "Content-Type": "application/json" };
    const res = await fetch(`${API}/sponsors/${encodeURIComponent(id)}`, { headers: H });
    if (!res.ok) return null;
    const input = inputFromFields(((await res.json()) as { fields?: Record<string, FsValue> }).fields ?? {});
    if (!input.name) return null;
    const ai = await checkCompanyData(input, deadline);
    if (!ai) return null;
    // the link rules show on the page anyway, so keep only what the AI adds
    const known = new Set(linkIssues(input).map((i) => i.field));
    const check: AiCheck = { ...ai, issues: ai.issues.filter((i) => !known.has(i.field)) };
    check.verdict = check.issues.length ? "check" : "ok";
    const fields = { aiCheck: JSON.stringify(check), aiCheckFor: aiCheckKey(input), aiCheckAt: new Date().toISOString() };
    const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&");
    const w = await fetch(`${API}/sponsors/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, {
      method: "PATCH",
      headers: H,
      body: JSON.stringify({ fields: fieldsOf(fields) }),
    });
    return w.ok ? check : null;
  } catch {
    return null;
  }
}

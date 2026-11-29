import { ask, parseJson, readWebsite } from "./ai";
import { domainOf } from "@/lib/duplicates";

// Company research that runs in the background when a sponsor is logged (or its pain point changes),
// so writing an email later is fast. Stored on the sponsor as `aiBrief` (JSON string).

const FREE_MAIL = /^(gmail|yahoo|hotmail|outlook|icloud|live)\./;

export type Brief = {
  overview?: string;
  offerings?: string;
  market?: string;
  momentum?: string;
  needs?: string;
  csr?: string;
  angle?: string;
  confidence?: string;
  pain?: string; // the pain point restated in the company's terms
  painWhy?: string; // why it matters to them now
  levers?: string[]; // ways a student event could help with that pain
  site?: string;
  searched?: boolean;
  sources?: { title: string; url: string }[];
};

export type CompanyInput = {
  name: string;
  partnerType?: string;
  website?: string;
  email?: string;
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  notes?: string;
  painPoint?: string;
};

export async function analyzeCompany(c: CompanyInput, deadline: number): Promise<Brief | null> {
  const emailDomain = domainOf(c.email ?? "");
  const site = c.website || (emailDomain && !FREE_MAIL.test(emailDomain) ? emailDomain : "");
  const siteText = await readWebsite(site);
  const known = {
    partnerType: c.partnerType || "",
    website: site,
    facebook: c.facebook || "",
    instagram: c.instagram || "",
    linkedin: c.linkedin || "",
    teamNotes: c.notes || "",
    teamPainPoint: c.painPoint || "",
  };
  const prompt = (search: boolean) =>
    [
      `Build a business brief about "${c.name}" (Egypt) for a student team that wants them as an event sponsor.`,
      `What the team already knows: ${JSON.stringify(known)}`,
      siteText ? `Text from their website:\n${siteText}` : "We couldn't read their website.",
      search
        ? "Use Google Search for: what they sell and to whom, their market position and competitors in Egypt, recent news (launches, expansion, campaigns, hiring), how business seems to be going, their marketing focus, and any CSR, education or youth programs or past event sponsorships."
        : "Use the website text and what you reliably know. Don't guess.",
      "Then analyse the team's pain point (if given; otherwise infer the most likely one): restate it in the company's terms, say why it matters to them now, and list 2–4 concrete ways a student tech event with ~300 attendees could help with it.",
      'Be factual. Write "unknown" for anything you don\'t know.',
      'Return ONLY JSON: {"overview": string, "offerings": string, "market": string, "momentum": string, "needs": string, "csr": string, "angle": string, "confidence": "high"|"medium"|"low", "pain": string, "painWhy": string, "levers": string[]}',
    ].join("\n\n");
  const r = await ask(prompt(true), { search: true, noSearchPrompt: prompt(false), timeoutMs: 40_000, deadline });
  if (!r.ok) return null;
  const b = parseJson<Brief>(r.text);
  if (!b) return null;
  return { ...b, site, searched: r.usedSearch, sources: r.sources };
}

/** Fields to write back on the sponsor (Firestore REST shape). */
export function briefFields(b: Brief, painPoint: string) {
  return {
    aiBrief: { stringValue: JSON.stringify(b).slice(0, 20000) },
    aiBriefPain: { stringValue: painPoint },
    aiBriefAt: { timestampValue: new Date().toISOString() },
  };
}

export function parseBrief(raw: string | undefined | null): Brief | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Brief;
  } catch {
    return null;
  }
}

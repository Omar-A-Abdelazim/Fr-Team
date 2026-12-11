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
  phone: string;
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

export type CheckFail = { error: string; status: number };

export async function checkCompanyData(c: CheckInput, deadline: number): Promise<AiCheck | CheckFail> {
  const siteText = c.website ? await readWebsite(c.website, 3000) : "";
  const prompt = [
    "You help a university student team (IEEE MET student branch, Egypt) filter the companies they plan to ask for sponsorship.",
    "A team member logged this company. Decide two things only: is the data usable, and does the company fit us. Flag a problem only if a checker would have to fix or delete the entry.",
    `Logged details: ${JSON.stringify({
      name: c.name,
      partnerType: `${c.partnerType} (this partner ${TYPE_MEANING[c.partnerType] ?? "type is unknown"})`,
      events: c.events.map((e) => EVENT_MEANING[e] ?? e),
      website: c.website,
      email: c.email,
      phone: c.phone ? "given" : "",
      facebook: c.facebook,
      instagram: c.instagram,
      linkedin: c.linkedin,
      notes: c.description,
    })}`,
    siteText ? `Text from their website:\n${siteText}` : "",
    [
      "Flag ONLY these:",
      "A. A social link that is not the company's own page or account: a group, one person's personal profile, a single post or video.",
      "B. A website or email that clearly belongs to a different company, or no way at all to reach them (no email, phone or social link).",
      "C. A name that is not a real company or organisation.",
      "D. The company doesn't offer what its partner type means (for example a software academy logged as Catering).",
      "E. The company doesn't suit the event it was logged for. For the kids event the offer must suit children (adult programming courses, nightlife, adult products don't).",
    ].join("\n"),
    [
      "NEVER flag these (they don't matter to us):",
      "- the contact name, or a contact name that equals the company name",
      "- tracking or extra parameters in a link that works (?igsh=, ?utm_, ?fbclid=), short links, http/https, www, trailing slashes",
      "- spelling, capital letters, formatting, a personal Gmail for a small business, missing notes",
      "- anything you're not sure about. When in doubt, don't flag it.",
    ].join("\n"),
    'Return ONLY JSON: {"issues": [{"field": "name"|"partnerType"|"events"|"website"|"email"|"facebook"|"instagram"|"linkedin"|"other", "note": string}]}.',
    'Each note is one plain English sentence of at most 15 words that says what is wrong, e.g. "The Facebook link is a group, not the company page." or "Adult coding bootcamp, doesn\'t suit the kids event." At most 3 issues. Use an empty list when nothing on the list above is wrong. An empty list is the usual answer.',
  ]
    .filter(Boolean)
    .join("\n\n");
  const r = await ask(prompt, { timeoutMs: 30_000, deadline });
  if (!r.ok) return { error: r.error, status: r.status };
  const out = parseJson<{ issues?: unknown }>(r.text);
  const check = out && Array.isArray(out.issues) ? parseAiCheck(JSON.stringify({ issues: out.issues })) : null;
  return check ?? { error: "The AI's answer came back garbled.", status: 502 };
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
    phone: g("phone"),
    facebook: g("facebook"),
    instagram: g("instagram"),
    linkedin: g("linkedin"),
    description: g("description"),
  };
}

/**
 * Reads the company, asks the AI and saves its opinion with the service account.
 * On failure nothing is saved, and the reason comes back so the page can say it.
 */
export async function runDataCheck(id: string, deadline: number, token?: string): Promise<{ check: AiCheck } | CheckFail> {
  const fail = (error: string, status = 502): CheckFail => ({ error, status });
  try {
    if (!token && !serviceAccountReady()) return fail("The server isn't set up for this.", 503);
    const t = token ?? (await serviceToken());
    const H = { Authorization: `Bearer ${t}`, "Content-Type": "application/json" };
    const res = await fetch(`${API}/sponsors/${encodeURIComponent(id)}`, { headers: H });
    if (!res.ok) return fail(res.status === 404 ? "This company isn't there anymore." : `Couldn't read the company (${res.status}).`, res.status === 404 ? 404 : 502);
    const cur = (await res.json()) as { fields?: Record<string, FsValue> };
    const input = inputFromFields(cur.fields ?? {});
    if (!input.name) return fail("The company has no name.", 400);
    // someone else (another checker's page or the cron) may have just done it
    const f0 = cur.fields ?? {};
    if (fromFs(f0.aiCheckFor) === aiCheckKey(input)) {
      const have = parseAiCheck(fromFs(f0.aiCheck));
      if (have) return { check: have };
    }
    const ai = await checkCompanyData(input, deadline);
    if ("error" in ai) return ai;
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
    return w.ok ? { check } : fail(`Couldn't save the AI's opinion (${w.status}).`);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Something went wrong.");
  }
}

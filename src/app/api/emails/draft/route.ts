import { FIRESTORE, getCaller, isFail, json } from "@/lib/server/auth";
import { ask, parseJson, readWebsite } from "@/lib/server/ai";
import { domainOf } from "@/lib/duplicates";

export const maxDuration = 300;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FREE_MAIL = /^(gmail|yahoo|hotmail|outlook|icloud|live)\./;

type Brief = {
  overview?: string;
  offerings?: string;
  market?: string;
  momentum?: string;
  needs?: string;
  csr?: string;
  angle?: string;
  confidence?: string;
};

async function loadBranchFacts(token: string) {
  const res = await fetch(`${FIRESTORE}/settings/branch`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return "";
  return ((await res.json()) as { fields?: { facts?: { stringValue?: string } } }).fields?.facts?.stringValue ?? "";
}

async function loadSponsor(id: string, token: string) {
  if (!id) return null;
  const res = await fetch(`${FIRESTORE}/sponsors/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const f = ((await res.json()) as { fields?: Record<string, { stringValue?: string }> }).fields ?? {};
  const g = (k: string) => f[k]?.stringValue ?? "";
  return {
    ownerId: g("ownerId"),
    name: g("name"),
    partnerType: g("partnerType"),
    website: g("website"),
    email: g("email"),
    facebook: g("facebook"),
    linkedin: g("linkedin"),
    description: g("description"),
    painPoint: g("painPoint"),
  };
}

export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (e) {
    return json({ error: `Server error: ${(e as Error).message}`.slice(0, 240) }, 500);
  }
}

async function handle(req: Request) {
  // Time budget: research must finish by ~55s and writing by ~110s, well under the function limit.
  const started = Date.now();
  const me = await getCaller(req);
  if (isFail(me)) return json({ error: me.error }, me.status);

  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const purpose = typeof b.purpose === "string" ? b.purpose.trim() : "";
  if (purpose.length < 15 || purpose.length > 2000) return json({ error: "Purpose must be 15 to 2000 characters." }, 400);
  const refs = b.references;
  if (
    !Array.isArray(refs) ||
    refs.length < 1 ||
    refs.length > 3 ||
    !refs.every((r) => typeof r === "string" && r.trim().length > 0 && r.length <= 4000)
  ) {
    return json({ error: "Send 1 to 3 reference emails, each up to 4000 characters." }, 400);
  }
  const t = (b.target ?? {}) as Record<string, unknown>;
  const company = typeof t.company === "string" ? t.company.trim() : "";
  const email = typeof t.email === "string" ? t.email.trim() : "";
  const contactName = typeof t.contactName === "string" ? t.contactName.trim().slice(0, 120) : "";
  const context = typeof t.context === "string" ? t.context.trim().slice(0, 2000) : "";
  const sponsorId = typeof t.sponsorId === "string" ? t.sponsorId.slice(0, 64) : "";
  const painInput = typeof t.painPoint === "string" ? t.painPoint.trim().slice(0, 1000) : "";
  const hasAttachment = b.hasAttachment !== false;
  if (company.length < 1 || company.length > 120) return json({ error: "Company must be 1 to 120 characters." }, 400);
  if (!EMAIL_RE.test(email) || email.length > 254) return json({ error: "Recipient email doesn't look valid." }, 400);

  // Everything the team already knows about this sponsor, plus their own website.
  const sp = await loadSponsor(sponsorId, me.token);
  const emailDomain = domainOf(email);
  const site = sp?.website || (emailDomain && !FREE_MAIL.test(emailDomain) ? emailDomain : "");
  const siteText = await readWebsite(site);
  const painPoint = painInput || sp?.painPoint || "";
  const known = {
    partnerType: sp?.partnerType || "",
    website: site,
    facebook: sp?.facebook || "",
    linkedin: sp?.linkedin || "",
    teamNotes: [sp?.description, context].filter(Boolean).join(" | "),
  };

  const branchFacts = await loadBranchFacts(me.token);
  const signature = [
    me.name || "FR team",
    me.position ? `${me.position}, IEEE MET Student Branch` : "Fundraising team, IEEE MET Student Branch",
    [me.email, me.phone].filter(Boolean).join(" · "),
  ].join("\n");

  // Step 1: research brief.
  const researchPrompt = (search: boolean) =>
    [
      `Build a short business brief about "${company}" (Egypt) for a student team that wants them as an event sponsor.`,
      `What we already know: ${JSON.stringify(known)}`,
      siteText ? `Text from their website:\n${siteText}` : "We couldn't read their website.",
      search
        ? "Use Google Search for: what they sell and to whom, their market position and competitors in Egypt, recent news (launches, expansion, campaigns, hiring, results), signs of how sales are going, their marketing focus and who they want to reach, and any CSR, education or youth programs and past event sponsorships."
        : "Use the website text and what you reliably know. Don't guess.",
      'Be factual. If something isn\'t known, write "unknown" rather than guessing.',
      'Return ONLY JSON: {"overview": string, "offerings": string, "market": string, "momentum": string (recent news / how business seems to be going), "needs": string (what they likely care about now, e.g. brand awareness with young people, hiring engineers, launching a product), "csr": string, "angle": string (the single most convincing reason THIS company would sponsor a 300-student engineering event), "confidence": "high"|"medium"|"low"}',
    ].join("\n\n");

  const research = await ask(researchPrompt(true), {
    search: true,
    noSearchPrompt: researchPrompt(false),
    timeoutMs: 30_000,
    deadline: started + 55_000,
  });
  if (!research.ok && research.status === 503) return json({ error: research.error }, 503);
  const brief: Brief = (research.ok && parseJson<Brief>(research.text)) || {};

  // Step 2: turn the company's pain point into the hook the email opens with.
  type Hook = { pain?: string; why?: string; hook?: string; bridge?: string; ask?: string; subject?: string };
  const hookPrompt = [
    `You help a student fundraising team write a cold email to ${company} (Egypt).`,
    `The team's read of the company's pain point / gap: ${painPoint || "(none given: infer the most likely one from the brief)"}`,
    `Business brief: ${JSON.stringify(brief)}`,
    `Our event and ask: ${purpose}`,
    "Analyse the pain point and design the email's hook:",
    "- pain: the problem in one plain sentence, in the company's terms.",
    "- why: why it matters to them right now (cost, missed customers, competitors) in one sentence.",
    "- hook: 1–2 sentences that open the email. Name the problem gently and specifically (no blame, no 'you are failing'), and make the reader want to keep reading because we can help with exactly that. No greetings, no 'I hope…', no self-introduction.",
    "- bridge: one sentence connecting that pain to our event/audience as a concrete fix (e.g. turning followers into real customers by putting the product in the hands of 300 students for two days).",
    "- ask: the specific partnership to ask for, fitted to their business and our event.",
    `- subject: a natural email subject a person would write, 3 to 7 words, about the hook for ${company}. No sender name, no 'IEEE MET' prefix, no colons, no ALL CAPS, no emojis, no exclamation marks, never generic ('Partnership opportunity', 'Sponsorship proposal').`,
    'Return ONLY JSON: {"pain": string, "why": string, "hook": string, "bridge": string, "ask": string, "subject": string}',
  ].join("\n");
  const hookRes = await ask(hookPrompt, { timeoutMs: 25_000, deadline: started + 80_000 });
  const hook: Hook = (hookRes.ok && parseJson<Hook>(hookRes.text)) || {};

  // Step 2: the email.
  const writePrompt = [
    "You write sponsorship outreach emails for the Fundraising (FR) team of the IEEE MET Student Branch (Mansoura, Egypt).",
    `Company: ${company}. Contact: ${contactName || "(no name given)"}.`,
    `Hook plan (use it): ${JSON.stringify(hook)}`,
    `Business brief (for accuracy only): ${JSON.stringify(brief)}`,
    `Facts about our branch you may use (only these, never invent numbers): ${branchFacts || "(none: don't mention past numbers)"}`,
    `Purpose of this email: ${purpose}`,
    "",
    "THE TEMPLATE. Follow the FIRST reference email closely: same structure, same paragraph order, same tone, similar length, same kind of closing line. Keep its good sentences almost word for word where they still fit; change only what must change for this company.",
    ...(refs as string[]).map((r, i) => `--- Reference ${i + 1}${i === 0 ? " (the template)" : ""} ---\n${r.trim()}`),
    "--- End of references ---",
    "",
    "Rules:",
    "- Replace the template's opening (and any 'I hope this email finds you well' / 'My name is' lines) with the hook from the hook plan, then the bridge. Everything else follows the template.",
    `- Ask for: ${hook.ask || "the partnership that fits their business"}. Never ask for something unrelated to what they do.`,
    contactName ? `- Greet ${contactName.split(" ")[0]} by first name, in the template's greeting style.` : "- No contact name: keep the template's greeting style but without a name (\"Hi there,\" / \"Hello <company> team,\"). Never \"Dear Hiring Manager\" or \"To whom it may concern\".",
    hasAttachment ? "- Say the proposal is attached." : "- Offer to send the proposal.",
    "- Never invent facts or numbers. Plain text, no links, no markdown, no bullet lists unless the template has them.",
    `- Subject: use "${hook.subject || ""}" if it's good; otherwise write one with the same rules (3–7 words, natural, specific to ${company}, no prefixes, no colons, no emojis).`,
    `- End with exactly this signature:\n${signature}`,
    "",
    'Return ONLY JSON: {"subject": string, "body": string}',
  ].join("\n");

  const r = await ask(writePrompt, { timeoutMs: 35_000, deadline: started + 110_000 });
  if (!r.ok) return json({ error: r.error }, r.status);
  const parsed = parseJson<{ subject?: unknown; body?: unknown }>(r.text);
  if (!parsed || typeof parsed.subject !== "string" || typeof parsed.body !== "string") {
    return json({ error: "The AI didn't return a usable draft. Try again." }, 502);
  }

  const lines = [
    hook.pain && `Their pain: ${hook.pain}`,
    hook.hook && `Our hook: ${hook.hook}`,
    brief.overview && `What they do: ${brief.overview}`,
    brief.market && `Market: ${brief.market}`,
    brief.momentum && `Lately: ${brief.momentum}`,
    brief.needs && `What they likely need: ${brief.needs}`,
    brief.csr && `CSR / youth: ${brief.csr}`,
    brief.angle && `Our angle: ${brief.angle}`,
  ].filter((x): x is string => !!x && !/:\s*unknown\.?$/i.test(x));
  const searched = research.ok && research.usedSearch;
  const summary = [
    !research.ok
      ? "Couldn't research this company right now, so the email is based on your notes only. Check it before sending."
      : !searched
        ? "Researched without a live web search, so double-check any facts."
        : brief.confidence === "low"
          ? "Little reliable information was found online. Check the facts before sending."
          : "",
    siteText ? `Read their website (${site}).` : "",
    ...lines,
  ]
    .filter(Boolean)
    .join("\n");

  // Keep subjects tidy even if the model slips.
  const subject = parsed.subject
    .replace(/^(subject|re|fwd)\s*:\s*/i, "")
    .replace(/[!]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 78);
  return json({
    subject,
    body: parsed.body.trim(),
    research: { summary, sources: research.ok ? research.sources : [] },
  });
}

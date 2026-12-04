import { FIRESTORE, getCaller, isFail, json } from "@/lib/server/auth";
import { ask, parseJson } from "@/lib/server/ai";
import { domainOf } from "@/lib/duplicates";
import { analyzeCompany, briefFields, parseBrief } from "@/lib/server/analyze";
import { BUILT_IN_TEMPLATES, type EmailTemplate } from "@/lib/templates";
import { GROUP_LABEL, GROUP_OF } from "@/lib/scoring";
import type { PartnerType } from "@/types";

export const maxDuration = 300;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FREE_MAIL = /^(gmail|yahoo|hotmail|outlook|icloud|live)\./;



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
    instagram: g("instagram"),
    description: g("description"),
    painPoint: g("painPoint"),
    aiBrief: g("aiBrief"),
    aiBriefPain: g("aiBriefPain"),
  };
}

/** Admin-curated example emails (plus the built-in ones), used as extra style references. */
async function loadLibrary(token: string): Promise<EmailTemplate[]> {
  const res = await fetch(`${FIRESTORE}/emailTemplates?pageSize=50`, { headers: { Authorization: `Bearer ${token}` } });
  const extra: EmailTemplate[] = [];
  if (res.ok) {
    const docs = ((await res.json()) as { documents?: { name: string; fields?: Record<string, { stringValue?: string }> }[] }).documents ?? [];
    for (const d of docs) {
      const f = d.fields ?? {};
      const body = f.body?.stringValue ?? "";
      if (body) extra.push({ id: d.name.split("/").pop()!, title: f.title?.stringValue ?? "", kind: f.kind?.stringValue ?? "", body });
    }
  }
  return [...extra, ...BUILT_IN_TEMPLATES];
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
  const painPoint = painInput || sp?.painPoint || "";

  // Step 1: company research. Usually done in the background when the sponsor was logged;
  // only run it now if it's missing or the pain point changed since.
  let brief = sp?.aiBrief && sp.aiBriefPain === painPoint ? parseBrief(sp.aiBrief) : null;
  let usedCache = !!brief;
  if (!brief) {
    brief = await analyzeCompany(
      {
        name: company,
        partnerType: sp?.partnerType,
        website: site,
        email,
        facebook: sp?.facebook,
        instagram: sp?.instagram,
        linkedin: sp?.linkedin,
        notes: [sp?.description, context].filter(Boolean).join(" | "),
        painPoint,
      },
      started + 55_000,
    );
    usedCache = false;
    if (brief && sponsorId) {
      const fields = briefFields(brief, painPoint);
      const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&");
      fetch(`${FIRESTORE}/sponsors/${encodeURIComponent(sponsorId)}?${mask}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` },
        body: JSON.stringify({ fields }),
      }).catch(() => undefined);
    }
  }
  brief = brief ?? {};
  const research = { ok: Object.keys(brief).length > 0, usedSearch: !!brief.searched, sources: brief.sources ?? [] };

  const [branchFacts, library] = await Promise.all([loadBranchFacts(me.token), loadLibrary(me.token)]);
  const group = sp?.partnerType ? GROUP_LABEL[GROUP_OF[sp.partnerType as PartnerType]] : "";
  const examples = [...library].sort((x, y) => Number(y.kind === group) - Number(x.kind === group)).slice(0, 4);
  const signature = [
    me.name || "FR team",
    me.position ? `${me.position}, IEEE MET Student Branch` : "Fundraising team, IEEE MET Student Branch",
    [me.replyEmail, me.phone].filter(Boolean).join(" · "),
  ].join("\n");

  // Step 2: turn the company's pain point into the hook the email opens with.
  type Hook = { pain?: string; why?: string; hook?: string; bridge?: string; ask?: string; subject?: string };
  const hookPrompt = [
    `You help a student fundraising team write a cold email to ${company} (Egypt).`,
    `The team's read of the company's pain point / gap: ${painPoint || "(none given: infer the most likely one from the brief)"}`,
    `Business brief (with pain analysis and levers): ${JSON.stringify({ ...brief, sources: undefined })}`,
    `Our event and ask: ${purpose}`,
    "Analyse the pain point and design the email's hook:",
    "- pain: the problem in one plain sentence, in the company's terms.",
    "- why: why it matters to them right now, in one sentence.",
    `- hook: 1–2 sentences that find the COMMON GROUND between ${company} and us: something they care about (their goal, audience or pain point) that our community and event naturally share or serve. It must be about both sides together, not only about us and not only about them (e.g. "Vodafone has been investing in Egypt's young tech talent, and that's exactly the community our hackathon brings together in Mansoura."). Concrete and specific to ${company}; no buzzwords ("synergy", "leverage", "scaling impact", "ground-level platforms"); no blame. It should make them curious, not explain everything.`,
    "- bridge: one short sentence hinting at what they'd gain by being part of it, without details (the details live in the proposal).",
    "- ask: a GENERAL invitation to partner/sponsor (e.g. \"to join us as a partner\"). Never name money, cash, funding amounts, or the exact items we want; never say \"we need\".",
    `- subject: a natural, specific subject that includes ${company} or our event name (taken from the purpose), 4 to 9 words. Not a slogan or campaign line ("Empowering youth through…" is wrong). No colons, ALL CAPS, emojis or exclamation marks; never generic ("Partnership opportunity", "Sponsorship proposal").`,
    'Return ONLY JSON: {"pain": string, "why": string, "hook": string, "bridge": string, "ask": string, "subject": string}',
  ].join("\n");
  const hookRes = await ask(hookPrompt, { timeoutMs: 25_000, deadline: started + (usedCache ? 35_000 : 80_000) });
  const hook: Hook = (hookRes.ok && parseJson<Hook>(hookRes.text)) || {};

  // Step 2: the email.
  const writePrompt = [
    "You write sponsorship outreach emails for the Fundraising (FR) team of the IEEE MET Student Branch (Mansoura, Egypt).",
    `Company: ${company}. Contact: ${contactName || "(no name given)"}.`,
    `Hook plan (use it): ${JSON.stringify(hook)}`,
    `Business brief (for accuracy only): ${JSON.stringify({ ...brief, sources: undefined })}`,
    `Facts about our branch you may use (only these, never invent numbers): ${branchFacts || "(none: don't mention past numbers)"}`,
    `Purpose of this email: ${purpose}`,
    "",
    "THE TEMPLATE. Follow the FIRST reference email closely: same structure, same paragraph order, same tone, similar length, same kind of closing line. Keep its good sentences almost word for word where they still fit; change only what must change for this company.",
    ...(refs as string[]).map((r, i) => `--- Reference ${i + 1}${i === 0 ? " (the template)" : ""} ---\n${r.trim()}`),
    "--- End of references ---",
    "More emails from our library that worked (learn their tone and wording; do NOT copy their event details):",
    ...examples.map((t, i) => `--- Library ${i + 1}: ${t.title} ---\n${t.body.slice(0, 1800)}`),
    "--- End of library ---",
    "",
    "Rules:",
    "- Keep EVERY paragraph and detail of the template (who we are, IEEE line, event description, date/place, proposal line, contact line, closing). Do not shorten or summarise the template. Adapt names and event details to the purpose.",
    "- Put the hook right after the greeting and the sender's one-line introduction (if the template has one), as its own paragraph. Then continue with the template. Don't place the hook in the middle of the template's flow.",
    `- The invitation stays general: ${hook.ask || "invite them to join us as a partner"}. Never write that we need cash/money/funding or list exactly what we want from them; never dig into detailed benefits. One short hint at the value is enough; the proposal has the details.`,
    "- Dates and deadlines: use ONLY dates written in the purpose. If the template asks for a reply by a date and the purpose gives none, drop that sentence (or say \"at your earliest convenience\"). Never invent a date.",
    `- The sender's role: wherever the template states the sender's role or title, use "${me.position || "member of the Fundraising team"}". Use the sender's real name (${me.name || "the sender"}).`,
    contactName ? `- Greet ${contactName.split(" ")[0]} by first name, in the template's greeting style.` : "- No contact name: keep the template's greeting style (e.g. \"Dear <Company> Team,\"). Never \"Dear Hiring Manager\" or \"To whom it may concern\".",
    hasAttachment ? "- Say the proposal is attached." : "- Offer to send the proposal.",
    "- Clean up punctuation: every sentence ends with a full stop; consistent capitalisation. Plain text, no links, no markdown, no emojis.",
    "- Never invent facts, numbers or dates. Avoid buzzwords and needy phrases (\"extremely grateful\", \"as soon as possible\").",
    `- Subject: use "${hook.subject || ""}" if it follows the subject rules; otherwise write one (4–9 words, includes ${company} or the event name, not a slogan, no colons, no emojis).`,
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
    brief.site ? `Read their website (${brief.site}).` : "",
    usedCache ? "Used the research saved when this sponsor was logged." : "",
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

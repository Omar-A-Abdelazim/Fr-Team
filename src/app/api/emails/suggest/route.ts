import { FIRESTORE, getCaller, isFail, json } from "@/lib/server/auth";
import { ask, parseJson } from "@/lib/server/ai";
import { parseBrief } from "@/lib/server/analyze";

export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * Suggests additions the member could put in their own email to this company, based on the
 * background research and pain point saved on the sponsor. Nothing is inserted automatically.
 */
export async function POST(req: Request) {
  try {
    const started = Date.now();
    const me = await getCaller(req);
    if (isFail(me)) return json({ error: me.error }, me.status);
    const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const sponsorId = str(b.sponsorId, 64);
    const company = str(b.company, 120);
    const body = str(b.body, 8000);
    const purpose = str(b.purpose, 2000);

    let brief = null;
    let pain = str(b.painPoint, 1000);
    if (sponsorId) {
      const res = await fetch(`${FIRESTORE}/sponsors/${encodeURIComponent(sponsorId)}`, { headers: { Authorization: `Bearer ${me.token}` } });
      if (res.ok) {
        const f = ((await res.json()) as { fields?: Record<string, { stringValue?: string }> }).fields ?? {};
        brief = parseBrief(f.aiBrief?.stringValue);
        pain = pain || f.painPoint?.stringValue || "";
      }
    }

    const prompt = [
      `A student fundraising team member wrote this email to ${company || "a company"} by hand. Suggest optional additions that would make it more convincing for THIS company.`,
      `What we know about the company: ${brief ? JSON.stringify({ ...brief, sources: undefined }) : "(no research saved yet)"}`,
      `Their pain point (team's view): ${pain || "(none given)"}`,
      purpose ? `What the email is for: ${purpose}` : "",
      `The member's email:\n${body || "(empty so far)"}`,
      "Give 3 to 5 suggestions. Each is ONE ready-to-paste sentence or short paragraph in the same language and tone as the email, plus a short title and where it fits.",
      "Good suggestions: a hook that finds common ground between them and us (their goals or pain point and our community/event), a short hint at what they'd gain (no detailed benefit lists), a relevant true fact about them, a clear next step. Keep the invitation general: never suggest asking for cash/money or listing exactly what we want. Never invent facts, numbers or dates; skip what's already in the email.",
      'Return ONLY JSON: {"suggestions": [{"title": string, "text": string, "where": "opening"|"middle"|"before closing"|"subject"}]}',
    ]
      .filter(Boolean)
      .join("\n\n");
    const r = await ask(prompt, { timeoutMs: 30_000, deadline: started + 50_000 });
    if (!r.ok) return json({ error: r.error }, r.status);
    const out = parseJson<{ suggestions?: { title?: string; text?: string; where?: string }[] }>(r.text);
    const suggestions = (out?.suggestions ?? [])
      .filter((s) => s.text)
      .slice(0, 5)
      .map((s) => ({ title: String(s.title ?? "Suggestion"), text: String(s.text), where: String(s.where ?? "middle") }));
    if (suggestions.length === 0) return json({ error: "No suggestions this time. Try again." }, 502);
    return json({ suggestions, researched: !!brief });
  } catch (e) {
    return json({ error: `Server error: ${(e as Error).message}`.slice(0, 240) }, 500);
  }
}

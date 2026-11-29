import { getCaller, isFail, json } from "@/lib/server/auth";
import { ask, parseJson } from "@/lib/server/ai";

export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Fixes spelling, grammar and punctuation only. The member's wording and style stay. */
export async function POST(req: Request) {
  try {
    const started = Date.now();
    const me = await getCaller(req);
    if (isFail(me)) return json({ error: me.error }, me.status);
    const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const subject = str(b.subject, 200);
    const body = str(b.body, 8000);
    if (body.length < 10) return json({ error: "Write the email first." }, 400);

    const prompt = [
      "Proofread this email. Fix ONLY spelling, grammar, punctuation, capitalisation and obviously wrong word choices.",
      "Do NOT rewrite sentences, change the tone, reorder anything, add or remove content, or change names, dates, numbers or the signature.",
      "Keep line breaks as they are. If something is already correct, leave it exactly as is.",
      `Subject: ${subject}`,
      `Body:\n${body}`,
      'Return ONLY JSON: {"subject": string, "body": string, "changes": [string] (short list like "recieve → receive", max 12; empty if nothing changed)}',
    ].join("\n\n");
    const r = await ask(prompt, { timeoutMs: 30_000, deadline: started + 50_000 });
    if (!r.ok) return json({ error: r.error }, r.status);
    const out = parseJson<{ subject?: string; body?: string; changes?: string[] }>(r.text);
    if (!out?.body) return json({ error: "Couldn't check the email. Try again." }, 502);
    return json({
      subject: (out.subject || subject).trim(),
      body: out.body.trim(),
      changes: (Array.isArray(out.changes) ? out.changes : []).slice(0, 12).map(String),
    });
  } catch (e) {
    return json({ error: `Server error: ${(e as Error).message}`.slice(0, 240) }, 500);
  }
}

import { getCaller, isFail, json } from "@/lib/server/auth";
import { ask, parseJson } from "@/lib/server/ai";

export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Edits a draft the way the member asks ("shorter", "more formal", "mention our Ramadan event"…). */
export async function POST(req: Request) {
  try {
    const started = Date.now();
    const me = await getCaller(req);
    if (isFail(me)) return json({ error: me.error }, me.status);
    const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const subject = str(b.subject, 200);
    const body = str(b.body, 8000);
    const instruction = str(b.instruction, 600);
    const company = str(b.company, 120);
    if (!body) return json({ error: "Write or generate the email first." }, 400);
    if (instruction.length < 3) return json({ error: "Say what to change." }, 400);

    const prompt = [
      `Edit this outreach email to ${company || "a company"} exactly as the sender asks. Change only what's needed; keep the signature, facts and overall structure unless told otherwise. Never invent facts or numbers.`,
      `Sender's request: ${instruction}`,
      `Current subject: ${subject}`,
      `Current body:\n${body}`,
      'Subject rules: 3 to 7 natural words, no colons, no emojis, no exclamation marks. Return ONLY JSON: {"subject": string, "body": string}',
    ].join("\n\n");
    const r = await ask(prompt, { timeoutMs: 30_000, deadline: started + 50_000 });
    if (!r.ok) return json({ error: r.error }, r.status);
    const out = parseJson<{ subject?: string; body?: string }>(r.text);
    if (!out?.body) return json({ error: "The AI didn't return a usable edit. Try again." }, 502);
    return json({ subject: (out.subject || subject).replace(/[!]+/g, "").trim().slice(0, 78), body: out.body.trim() });
  } catch (e) {
    return json({ error: `Server error: ${(e as Error).message}`.slice(0, 240) }, 500);
  }
}

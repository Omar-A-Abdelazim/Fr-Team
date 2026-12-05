import { connection } from "next/server";
import { json } from "@/lib/server/auth";
import { mailDef, type MailContent } from "@/lib/team-mail";
import { loadOverrides, mailCaller, recentLogs, saveOverrides } from "@/lib/server/team-mail-server";

// Saved wording for the six team mails, plus the latest sends. Open to HR and admins.

export async function GET(req: Request) {
  await connection();
  const auth = await mailCaller(req);
  if (auth instanceof Response) return auth;
  const [overrides, logs] = await Promise.all([loadOverrides(auth.token), recentLogs(auth.token)]);
  return json({ overrides, logs, me: { name: auth.me.name, role: auth.me.role, position: auth.me.position } });
}

export async function PUT(req: Request) {
  await connection();
  const auth = await mailCaller(req);
  if (auth instanceof Response) return auth;
  const b = ((await req.json().catch(() => null)) ?? {}) as { id?: string; reset?: boolean; content?: Partial<MailContent> };
  const def = mailDef(String(b.id ?? ""));
  if (!def) return json({ error: "Unknown email." }, 400);
  const all = await loadOverrides(auth.token);
  if (b.reset) delete all[def.id];
  else {
    const c = b.content ?? {};
    const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const next: MailContent = {
      subject: clean(c.subject, 200),
      heading: clean(c.heading, 120),
      body: clean(c.body, 3000),
      button: clean(c.button, 60),
    };
    if (!next.subject || !next.heading || !next.body || !next.button) return json({ error: "Subject, title, text and button can't be empty." }, 400);
    all[def.id] = next;
  }
  try {
    await saveOverrides(auth.token, all);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't save." }, 502);
  }
  return json({ ok: true, overrides: all });
}

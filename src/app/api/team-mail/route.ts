import { connection } from "next/server";
import { json } from "@/lib/server/auth";
import { findMail, type CustomMail, type MailContent } from "@/lib/team-mail";
import { cleanContent, cleanCustom, loadRecipients, loadSaved, mailCaller, recentLogs, saveSaved } from "@/lib/server/team-mail-server";

// Everything the Team mails page needs in one request: saved wording, custom mails, the latest sends and the people list.
// Open to HR and admins.

export const maxDuration = 60;

export async function GET(req: Request) {
  await connection();
  const auth = await mailCaller(req);
  if (auth instanceof Response) return auth;
  try {
    const [saved, logs, people] = await Promise.all([loadSaved(auth.token), recentLogs(auth.token), loadRecipients(auth.token, true)]);
    return json({ ...saved, logs, people, me: { name: auth.me.name, role: auth.me.role, position: auth.me.position } });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't load team mails." }, 502);
  }
}

type Body = { action?: "save" | "reset" | "create" | "delete"; id?: string; content?: Partial<MailContent>; mail?: Partial<CustomMail> };

export async function PUT(req: Request) {
  await connection();
  const auth = await mailCaller(req);
  if (auth instanceof Response) return auth;
  const b = ((await req.json().catch(() => null)) ?? {}) as Body;
  const saved = await loadSaved(auth.token);

  if (b.action === "create") {
    const c = cleanCustom(b.mail, `custom-${crypto.randomUUID().slice(0, 8)}`);
    if (typeof c === "string") return json({ error: c }, 400);
    if (saved.custom.length >= 20) return json({ error: "That's a lot of custom emails. Delete one you don't use first." }, 400);
    saved.custom.push(c);
  } else {
    const def = findMail(String(b.id ?? ""), saved.custom);
    if (!def) return json({ error: "Unknown email." }, 400);
    if (b.action === "delete") {
      if (!def.custom) return json({ error: "Built-in emails can't be deleted. Use Edit instead." }, 400);
      saved.custom = saved.custom.filter((c) => c.id !== def.id);
    } else if (b.action === "reset") {
      delete saved.overrides[def.id];
    } else {
      const next = cleanContent(b.content);
      if (!next) return json({ error: "Subject, title, text and button can't be empty." }, 400);
      if (def.custom) saved.custom = saved.custom.map((c) => (c.id === def.id ? { ...c, content: next } : c));
      else saved.overrides[def.id] = next;
    }
  }
  try {
    await saveSaved(auth.token, saved);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't save." }, 502);
  }
  return json({ ok: true, ...saved });
}

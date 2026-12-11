import { connection } from "next/server";
import { json } from "@/lib/server/auth";
import { fieldsOf, type FsValue } from "@/lib/server/gcp";
import { all } from "@/lib/server/hr-stats";
import { API, reviewCaller } from "@/lib/server/review-server";
import { splitAmong } from "@/lib/review";
import { runDataCheck } from "@/lib/server/data-check";
import type { EventTag, PartnerType } from "@/types";

// Data check actions on any company: mark checked or not, fix its details, or delete it.
// A deleted company is copied to deletedSponsors first, so Omar can see it and bring it back.

const TYPES: PartnerType[] = ["Fund", "Catering", "Host", "Courses", "Technical", "Logistics"];
const TEXT: Record<string, number> = { name: 120, contactName: 120, website: 500, email: 200, phone: 120, facebook: 500, instagram: 500, linkedin: 500, description: 3000 };

export const maxDuration = 60;

export async function POST(req: Request) {
  await connection();
  const auth = await reviewCaller(req);
  if (auth instanceof Response) return auth;
  const { me, token } = auth;
  const H = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const b = ((await req.json().catch(() => null)) ?? {}) as { action?: string; id?: string; patch?: Record<string, unknown>; why?: string };
  const id = typeof b.id === "string" ? b.id.replace(/[^\w-]/g, "").slice(0, 100) : "";
  if (!id) return json({ error: "Which company?" }, 400);
  const now = new Date();

  if (b.action === "assign") {
    const list = (await all(token, "sponsors", ["createdAt", "reviewer", "creditOnly"])).filter((x) => x.creditOnly !== true);
    const split = splitAmong(list.map((x) => ({ id: x.id, createdAt: typeof x.createdAt === "string" ? x.createdAt : "", reviewer: typeof x.reviewer === "string" ? x.reviewer : null })));
    const todo = list.filter((x) => !x.reviewer);
    for (let i = 0; i < todo.length; i += 400) {
      const writes = todo.slice(i, i + 400).map((x) => ({
        update: { name: `${API.replace("https://firestore.googleapis.com/v1/", "")}/sponsors/${x.id}`, fields: fieldsOf({ reviewer: split.get(x.id) }) },
        updateMask: { fieldPaths: ["reviewer"] },
        currentDocument: { exists: true },
      }));
      const r = await fetch(`${API}:commit`, { method: "POST", headers: H, body: JSON.stringify({ writes }) });
      if (!r.ok) return json({ error: `Couldn't save the split (${r.status}).` }, 502);
    }
    return json({ ok: true, assigned: todo.length });
  }

  const patch = async (fields: Record<string, unknown>) => {
    const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&");
    const r = await fetch(`${API}/sponsors/${id}?${mask}&currentDocument.exists=true`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: fieldsOf(fields) }) });
    if (r.status === 404 || r.status === 400) return json({ error: "This company isn't there anymore." }, 404);
    if (!r.ok) return json({ error: `Couldn't save (${r.status}). Try again.` }, 502);
    return json({ ok: true });
  };

  // Ask the AI for its opinion on one company now (for companies logged before the AI check existed).
  if (b.action === "aicheck") {
    const r = await runDataCheck(id, Date.now() + 50_000, token);
    if ("error" in r) return json({ error: r.error, quota: r.status === 429 }, r.status === 429 ? 429 : r.status === 404 ? 404 : 502);
    return json({ ok: true, check: r.check });
  }

  if (b.action === "check") return patch({ checkedBy: me.uid, checkedByName: me.name, checkedAt: now.toISOString() });
  if (b.action === "uncheck") return patch({ checkedBy: null, checkedByName: null, checkedAt: null });

  if (b.action === "edit") {
    const p = b.patch ?? {};
    const out: Record<string, unknown> = {};
    for (const [k, max] of Object.entries(TEXT)) if (typeof p[k] === "string") out[k] = (p[k] as string).trim().slice(0, max);
    if (typeof p.partnerType === "string" && TYPES.includes(p.partnerType as PartnerType)) out.partnerType = p.partnerType;
    if (Array.isArray(p.events)) out.events = p.events.filter((x): x is EventTag => typeof x === "string").slice(0, 6);
    if ("name" in out && String(out.name).length < 2) return json({ error: "The company needs a name." }, 400);
    if (!Object.keys(out).length) return json({ error: "Nothing to save." }, 400);
    // fixing it also marks it checked
    return patch({ ...out, updatedAt: now, checkedBy: me.uid, checkedByName: me.name, checkedAt: now.toISOString() });
  }

  if (b.action === "delete") {
    const got = await fetch(`${API}/sponsors/${id}`, { headers: H });
    if (!got.ok) return json({ error: "This company isn't there anymore." }, 404);
    const fields = ((await got.json()) as { fields?: Record<string, FsValue> }).fields ?? {};
    const copy = {
      fields: {
        ...fields,
        ...fieldsOf({ deletedBy: me.uid, deletedByName: me.name, deletedAt: now.toISOString(), deleteReason: String(b.why ?? "").trim().slice(0, 300) }),
      },
    };
    const saved = await fetch(`${API}/deletedSponsors/${id}`, { method: "PATCH", headers: H, body: JSON.stringify(copy) });
    if (!saved.ok) return json({ error: `Couldn't delete (${saved.status}). Try again.` }, 502);
    const del = await fetch(`${API}/sponsors/${id}`, { method: "DELETE", headers: H });
    if (!del.ok) return json({ error: `Couldn't delete (${del.status}). Try again.` }, 502);
    return json({ ok: true });
  }

  return json({ error: "Unknown action." }, 400);
}

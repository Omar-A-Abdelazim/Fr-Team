import { connection } from "next/server";
import { FB_PROJECT, getCaller, isFail, json } from "@/lib/server/auth";
import { fieldsOf, fromFs, serviceAccountReady, serviceToken, type FsValue } from "@/lib/server/gcp";
import { normalizeEmail, normalizePhone } from "@/lib/duplicates";
import { collectPointsFor } from "@/lib/scoring";
import type { PartnerType } from "@/types";

// Admins only. A flagged entry is the same company as the one it matched, found again: the finder keeps the
// points minus one, and the entry counts as a company for them.
// - different email: the entry stays theirs (they can email it), marked as a second find
// - same email, something else new (phone, contact, links): that's added to the first entry, theirs becomes points only
// - nothing new: points only, nothing changes on the first entry

const API = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;
const EXTRA = ["contactName", "website", "facebook", "instagram", "linkedin"] as const;

async function read(H: Record<string, string>, id: string) {
  const r = await fetch(`${API}/sponsors/${id}`, { headers: H });
  if (!r.ok) return null;
  const f = ((await r.json()) as { fields?: Record<string, FsValue> }).fields ?? {};
  return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromFs(v)])) as Record<string, unknown>;
}

async function patch(H: Record<string, string>, id: string, fields: Record<string, unknown>) {
  const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&");
  return fetch(`${API}/sponsors/${id}?${mask}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: fieldsOf(fields) }) });
}

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const phones = (v: string) => v.split(/[\/,;|]| - /).map(normalizePhone).filter(Boolean);

export async function POST(req: Request) {
  await connection();
  const me = await getCaller(req);
  if (isFail(me)) return json({ error: me.error }, me.status);
  if (me.role !== "admin") return json({ error: "Only admins can do this." }, 403);
  if (!serviceAccountReady()) return json({ error: "The server isn't set up for this yet." }, 503);
  const b = ((await req.json().catch(() => null)) ?? {}) as { id?: string };
  const id = typeof b.id === "string" ? b.id.replace(/[^\w-]/g, "").slice(0, 100) : "";
  if (!id) return json({ error: "Which entry?" }, 400);

  const H = { Authorization: `Bearer ${await serviceToken()}`, "Content-Type": "application/json" };
  const entry = await read(H, id);
  if (!entry) return json({ error: "This entry isn't there anymore." }, 404);
  const matchId = s((entry.duplicateFlag as { matchId?: string } | null)?.matchId);
  const first = matchId ? await read(H, matchId) : null;
  if (!first) return json({ error: "The company it matched isn't there anymore. Use Different or Repeat instead." }, 404);

  const type = (s(first.partnerType) || s(entry.partnerType) || "Courses") as PartnerType;
  const points = collectPointsFor(type, true);
  const now = new Date();
  const common = { sharedFrom: matchId, points, approved: true, reviewed: true, duplicateFlag: null, approvedAt: now, updatedAt: now };

  const email = normalizeEmail(s(entry.email));
  if (email && email !== normalizeEmail(s(first.email))) {
    const r = await patch(H, id, common);
    if (!r.ok) return json({ error: `Couldn't save (${r.status}).` }, 502);
    return json({ ok: true, outcome: "store", points });
  }

  // same email (or none): move anything new to the first entry
  const add: Record<string, unknown> = {};
  const known = new Set(phones(s(first.phone)));
  const newPhones = s(entry.phone) ? s(entry.phone).split(/[\/,;|]| - /).map((p) => p.trim()).filter((p) => p && !known.has(normalizePhone(p))) : [];
  if (newPhones.length) add.phone = [s(first.phone), ...newPhones].filter(Boolean).join(" / ");
  for (const k of EXTRA) if (s(entry[k]) && !s(first[k])) add[k] = s(entry[k]);
  if (Object.keys(add).length) {
    const r = await patch(H, matchId, { ...add, updatedAt: now });
    if (!r.ok) return json({ error: `Couldn't update the first entry (${r.status}).` }, 502);
  }
  const r = await patch(H, id, {
    ...common,
    creditOnly: true,
    email: "", phone: "", contactName: "", website: "", facebook: "", instagram: "", linkedin: "", description: "",
  });
  if (!r.ok) return json({ error: `Couldn't save (${r.status}).` }, 502);
  return json({ ok: true, outcome: Object.keys(add).length ? "added" : "points", points, added: Object.keys(add) });
}

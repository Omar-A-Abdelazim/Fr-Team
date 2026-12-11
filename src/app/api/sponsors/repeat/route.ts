import { connection } from "next/server";
import { FB_PROJECT, getCaller, isFail, json } from "@/lib/server/auth";
import { fieldsOf, fromFs, serviceAccountReady, serviceToken, type FsValue } from "@/lib/server/gcp";
import { REPEAT_PENALTY } from "@/lib/scoring";

// Admins only: an entry is the same company logged again. It's removed, so its points and its company count go,
// and the person who logged it loses REPEAT_PENALTY on top, in the week they logged it.

const API = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;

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
  const got = await fetch(`${API}/sponsors/${id}`, { headers: H });
  if (!got.ok) return json({ error: "This entry isn't there anymore." }, 404);
  const raw = ((await got.json()) as { fields?: Record<string, FsValue> }).fields ?? {};
  const s = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, fromFs(v)])) as Record<string, unknown>;
  const createdAt = typeof s.createdAt === "string" && Date.parse(s.createdAt) ? new Date(s.createdAt) : new Date();

  const penalty = {
    name: `Repeat: ${String(s.name ?? "")}`.slice(0, 140),
    partnerType: s.partnerType ?? "Courses",
    events: [],
    website: "", email: "", phone: "", facebook: "", instagram: "", linkedin: "", description: "",
    ownerId: s.ownerId,
    ownerName: s.ownerName,
    status: "not_contacted",
    refusal: null,
    approved: true,
    reviewed: true,
    duplicateFlag: null,
    creditOnly: true,
    penalty: true,
    points: REPEAT_PENALTY,
    removedBy: me.name,
    statusHistory: [],
    createdAt,
    updatedAt: new Date(),
  };
  const made = await fetch(`${API}/sponsors`, { method: "POST", headers: H, body: JSON.stringify({ fields: fieldsOf(penalty) }) });
  if (!made.ok) return json({ error: `Couldn't save the penalty (${made.status}).` }, 502);
  const del = await fetch(`${API}/sponsors/${id}`, { method: "DELETE", headers: H });
  if (!del.ok) return json({ error: `Couldn't remove the entry (${del.status}).` }, 502);
  return json({ ok: true, owner: String(s.ownerName ?? "") });
}

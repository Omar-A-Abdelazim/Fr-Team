import { connection } from "next/server";
import { FB_PROJECT, getCaller, isFail, json } from "@/lib/server/auth";
import { fieldsOf, fromFs, serviceAccountReady, serviceToken, type FsValue } from "@/lib/server/gcp";

// Admins only: add or take off points by hand (to fix a mistake). Saved as a hidden entry, so it shows up in
// points and the leaderboard but not in any list. Doesn't count as a company.

const API = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;

export async function POST(req: Request) {
  await connection();
  const me = await getCaller(req);
  if (isFail(me)) return json({ error: me.error }, me.status);
  if (me.role !== "admin") return json({ error: "Only admins can change points." }, 403);
  if (!serviceAccountReady()) return json({ error: "The server isn't set up for this yet." }, 503);
  const b = ((await req.json().catch(() => null)) ?? {}) as { memberId?: string; points?: number; reason?: string };
  const memberId = typeof b.memberId === "string" ? b.memberId.replace(/[^\w-]/g, "").slice(0, 128) : "";
  const points = Math.round(Number(b.points));
  const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 120) : "";
  if (!memberId) return json({ error: "Which member?" }, 400);
  if (!points || Math.abs(points) > 200) return json({ error: "Enter a number of points between -200 and 200 (not 0)." }, 400);
  if (!reason) return json({ error: "Write a short reason." }, 400);

  const H = { Authorization: `Bearer ${await serviceToken()}`, "Content-Type": "application/json" };
  const u = await fetch(`${API}/users/${memberId}`, { headers: H });
  if (!u.ok) return json({ error: "Member not found." }, 404);
  const uf = ((await u.json()) as { fields?: Record<string, FsValue> }).fields ?? {};
  const now = new Date();
  const doc = {
    name: `Points ${points > 0 ? "+" : ""}${points}: ${reason}`,
    partnerType: "Courses",
    events: [],
    website: "", email: "", phone: "", facebook: "", instagram: "", linkedin: "", description: reason,
    ownerId: memberId,
    ownerName: String(fromFs(uf.name) ?? ""),
    status: "not_contacted",
    refusal: null,
    approved: true,
    reviewed: true,
    duplicateFlag: null,
    creditOnly: true,
    adjustment: points,
    points,
    adjustedBy: me.name,
    statusHistory: [],
    createdAt: now,
    updatedAt: now,
  };
  const r = await fetch(`${API}/sponsors`, { method: "POST", headers: H, body: JSON.stringify({ fields: fieldsOf(doc) }) });
  if (!r.ok) return json({ error: `Couldn't save (${r.status}).` }, 502);
  return json({ ok: true });
}

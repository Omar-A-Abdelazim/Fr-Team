import { connection } from "next/server";
import { json } from "@/lib/server/auth";
import { fromFs, type FsValue } from "@/lib/server/gcp";
import { DELETION_REVIEWER } from "@/lib/review";
import { API, reviewCaller } from "@/lib/server/review-server";

// What the data checkers deleted. Omar only. He can bring a company back exactly as it was.

const KEEP = ["reviewer", "name", "partnerType", "ownerName", "email", "contactName", "phone", "website", "deletedByName", "deletedAt", "deleteReason", "points"];

async function guard(req: Request) {
  const auth = await reviewCaller(req);
  if (auth instanceof Response) return auth;
  if (auth.key !== DELETION_REVIEWER) return json({ error: "Only Omar sees deleted companies." }, 403);
  return auth;
}

export async function GET(req: Request) {
  await connection();
  // ?counts=1: how many each checker filtered out. Open to all four; the full list is Omar's only.
  if (new URL(req.url).searchParams.get("counts") === "1") {
    const a = await reviewCaller(req);
    if (a instanceof Response) return a;
    const r = await fetch(`${API}/deletedSponsors?pageSize=1000&mask.fieldPaths=reviewer`, { headers: { Authorization: `Bearer ${a.token}` } });
    const docs = r.ok ? (((await r.json()) as { documents?: { fields?: Record<string, FsValue> }[] }).documents ?? []) : [];
    const counts: Record<string, number> = {};
    for (const d of docs) {
      const k = String(fromFs(d.fields?.reviewer) ?? "");
      if (k) counts[k] = (counts[k] ?? 0) + 1;
    }
    return json({ counts });
  }
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const res = await fetch(`${API}/deletedSponsors?pageSize=300`, { headers: { Authorization: `Bearer ${auth.token}` } });
  if (!res.ok) return json({ items: [] });
  const docs = ((await res.json()) as { documents?: { name: string; fields: Record<string, FsValue> }[] }).documents ?? [];
  const items = docs
    .map((d) => ({ id: d.name.split("/").pop()!, ...Object.fromEntries(KEEP.map((k) => [k, fromFs(d.fields[k]) ?? ""])) }) as Record<string, unknown> & { id: string; deletedAt: string })
    .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  return json({ items });
}

/** Restore a deleted company, or clear it from the list for good. */
export async function POST(req: Request) {
  await connection();
  const auth = await guard(req);
  if (auth instanceof Response) return auth;
  const H = { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" };
  const b = ((await req.json().catch(() => null)) ?? {}) as { id?: string; action?: string };
  const id = typeof b.id === "string" ? b.id.replace(/[^\w-]/g, "").slice(0, 100) : "";
  if (!id) return json({ error: "Which company?" }, 400);
  if (b.action === "restore") {
    const got = await fetch(`${API}/deletedSponsors/${id}`, { headers: H });
    if (!got.ok) return json({ error: "It's not in the deleted list anymore." }, 404);
    const fields = { ...(((await got.json()) as { fields?: Record<string, FsValue> }).fields ?? {}) };
    for (const k of ["deletedBy", "deletedByName", "deletedAt", "deleteReason"]) delete fields[k];
    const put = await fetch(`${API}/sponsors/${id}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields }) });
    if (!put.ok) return json({ error: `Couldn't restore (${put.status}).` }, 502);
  }
  if (b.action !== "restore" && b.action !== "dismiss") return json({ error: "Unknown action." }, 400);
  await fetch(`${API}/deletedSponsors/${id}`, { method: "DELETE", headers: H });
  return json({ ok: true });
}

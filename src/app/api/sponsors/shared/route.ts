import { connection } from "next/server";
import { FB_PROJECT, getCaller, isFail, json } from "@/lib/server/auth";
import { fieldsOf, fromFs, serviceAccountReady, serviceToken, type FsValue } from "@/lib/server/gcp";
import { sharedOutcome, sharedPoints, sharedReason } from "@/lib/shared-find";
import type { EventTag, PartnerType } from "@/types";

// A member found a company that's already on the site and says it's the same company.
// Done on the server so the half points and the phone added to someone else's entry can't be faked from the browser.

const API = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;
const TYPES: PartnerType[] = ["Fund", "Catering", "Host", "Courses", "Technical", "Logistics"];
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  await connection();
  const me = await getCaller(req);
  if (isFail(me)) return json({ error: me.error }, me.status);
  if (me.role === "hr") return json({ error: "HR accounts don't log companies." }, 403);
  if (!serviceAccountReady()) return json({ error: "The server isn't set up for this yet." }, 503);

  const b = ((await req.json().catch(() => null)) ?? {}) as { existingId?: string; draft?: Record<string, unknown> };
  const existingId = str(b.existingId, 100);
  const d = b.draft ?? {};
  if (!existingId) return json({ error: "Which company is it the same as?" }, 400);

  const token = await serviceToken();
  const H = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const res = await fetch(`${API}/sponsors/${existingId}`, { headers: H });
  if (!res.ok) return json({ error: "The first entry isn't there anymore. Save it as a new company instead." }, 404);
  const f = ((await res.json()) as { fields?: Record<string, FsValue> }).fields ?? {};
  const existing = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromFs(v)])) as Record<string, unknown>;
  if (existing.creditOnly === true) return json({ error: "Pick the original entry." }, 400);
  if (existing.ownerId === me.uid) return json({ error: "You already logged this company." }, 400);

  const draft = {
    name: str(d.name, 120),
    partnerType: (TYPES.includes(d.partnerType as PartnerType) ? d.partnerType : existing.partnerType) as PartnerType,
    events: Array.isArray(d.events) ? (d.events.filter((x) => typeof x === "string").slice(0, 6) as EventTag[]) : [],
    website: str(d.website),
    email: str(d.email, 200),
    contactName: str(d.contactName, 120),
    phone: str(d.phone, 60),
    facebook: str(d.facebook),
    instagram: str(d.instagram),
    linkedin: str(d.linkedin),
    description: str(d.description, 3000),
    painPoint: str(d.painPoint, 2000),
  };
  const outcome = sharedOutcome(draft, { email: String(existing.email ?? ""), phone: String(existing.phone ?? "") });
  // points follow the first entry's type, so changing the type can't raise them
  const type = (existing.partnerType as PartnerType) ?? draft.partnerType;
  const points = sharedPoints(type);
  const now = new Date();
  const reason = sharedReason(outcome, me.name, String(existing.ownerName ?? "someone"));
  const base = {
    ownerId: me.uid,
    ownerName: me.name,
    status: "not_contacted",
    refusal: null,
    approved: true,
    reviewed: false,
    duplicateFlag: { matchId: existingId, matchName: String(existing.name ?? ""), matchedOn: [], reason, byAi: false },
    sharedFrom: existingId,
    points,
    statusHistory: [],
    createdAt: now,
    updatedAt: now,
  };

  const doc =
    outcome === "store"
      ? { ...draft, name: draft.name || String(existing.name ?? ""), partnerType: type, ...base }
      : {
          // keep what they typed so admins can compare it; credits never show in lists or the composer
          ...draft,
          name: draft.name || String(existing.name ?? ""),
          partnerType: type,
          events: draft.events.length ? draft.events : Array.isArray(existing.events) ? existing.events : [],
          creditOnly: true,
          ...base,
        };
  const made = await fetch(`${API}/sponsors`, { method: "POST", headers: H, body: JSON.stringify({ fields: fieldsOf(doc) }) });
  if (!made.ok) return json({ error: `Couldn't save (${made.status}). Try again.` }, 502);
  const id = ((await made.json()) as { name: string }).name.split("/").pop()!;

  if (outcome === "phone") {
    const old = String(existing.phone ?? "").trim();
    const phone = old ? `${old} / ${draft.phone}` : draft.phone;
    await fetch(`${API}/sponsors/${existingId}?updateMask.fieldPaths=phone&updateMask.fieldPaths=updatedAt`, {
      method: "PATCH",
      headers: H,
      body: JSON.stringify({ fields: fieldsOf({ phone, updatedAt: now }) }),
    });
  }
  return json({ ok: true, outcome, points, id: outcome === "store" ? id : null, name: doc.name });
}

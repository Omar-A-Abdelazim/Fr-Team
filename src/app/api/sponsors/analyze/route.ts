import { after } from "next/server";
import { FIRESTORE, getCaller, isFail, json } from "@/lib/server/auth";
import { analyzeCompany, briefFields } from "@/lib/server/analyze";
import { runDataCheck } from "@/lib/server/data-check";

export const maxDuration = 120;

/**
 * Starts background research for one sponsor and returns immediately.
 * The result is saved on the sponsor (with the member's own token, so rules apply).
 */
export async function POST(req: Request) {
  const me = await getCaller(req);
  if (isFail(me)) return json({ error: me.error }, me.status);
  const b = ((await req.json().catch(() => null)) ?? {}) as { sponsorId?: unknown };
  const id = typeof b.sponsorId === "string" ? b.sponsorId.slice(0, 64) : "";
  if (!id) return json({ error: "Missing sponsor." }, 400);

  const res = await fetch(`${FIRESTORE}/sponsors/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${me.token}` } });
  if (!res.ok) return json({ error: "Sponsor not found." }, 404);
  const f = ((await res.json()) as { fields?: Record<string, { stringValue?: string }> }).fields ?? {};
  const g = (k: string) => f[k]?.stringValue ?? "";
  if (g("ownerId") !== me.uid && me.role !== "admin") return json({ error: "Not your sponsor." }, 403);

  // A new company also gets the AI's data check for the Data check page (saved with the service account).
  // (skipped inside when the saved opinion still matches the details)
  after(() => runDataCheck(id, Date.now() + 100_000).then(() => undefined));

  after(async () => {
    const started = Date.now();
    const brief = await analyzeCompany(
      {
        name: g("name"),
        partnerType: g("partnerType"),
        website: g("website"),
        email: g("email"),
        facebook: g("facebook"),
        instagram: g("instagram"),
        linkedin: g("linkedin"),
        notes: g("description"),
        painPoint: g("painPoint"),
      },
      started + 100_000,
    );
    if (!brief) return; // the cron backfill will retry later
    const fields = briefFields(brief, g("painPoint"));
    const mask = Object.keys(fields)
      .map((k) => `updateMask.fieldPaths=${k}`)
      .join("&");
    await fetch(`${FIRESTORE}/sponsors/${encodeURIComponent(id)}?${mask}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` },
      body: JSON.stringify({ fields }),
    }).catch(() => undefined);
  });

  return json({ ok: true, queued: true });
}

import { connection } from "next/server";
import { FB_PROJECT, json } from "@/lib/server/auth";
import { fieldsOf, fromFs, serviceAccountReady, serviceToken, type FsValue } from "@/lib/server/gcp";
import { blobUrlOk, cairoDay, mailReady, sendFromTeamGmail } from "@/lib/server/mailer";
import { analyzeCompany, briefFields } from "@/lib/server/analyze";
import { saveHrStats } from "@/lib/server/hr-stats";
import { inputFromFields, runDataCheck } from "@/lib/server/data-check";
import { aiCheckKey } from "@/lib/ai-check";

// Called every few minutes by an outside cron (cron-job.org) with ?key=CRON_SECRET.
// Sends scheduled emails whose time has come, logs them like normal sends, and marks the sponsor contacted.

export const maxDuration = 300;

const DB = `projects/${FB_PROJECT}/databases/(default)/documents`;
const API = `https://firestore.googleapis.com/v1/${DB}`;
const PER_RUN = 20;

type Doc = { name: string; updateTime: string; fields: Record<string, FsValue> };

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const url = new URL(req.url);
  const header = req.headers.get("authorization") ?? "";
  return url.searchParams.get("key") === secret || header === `Bearer ${secret}`;
}

async function fs(token: string, path: string, init: RequestInit = {}) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
}

async function patch(token: string, doc: string, data: Record<string, unknown>, updateTime?: string) {
  const mask = Object.keys(data)
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join("&");
  const pre = updateTime ? `&currentDocument.updateTime=${encodeURIComponent(updateTime)}` : "";
  return fetch(`https://firestore.googleapis.com/v1/${doc}?${mask}${pre}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: fieldsOf(data) }),
  });
}

/** Researches sponsors that were never analysed (or whose pain point changed), a couple per run. */
async function backfillBriefs(token: string, until: number) {
  const q = await fs(token, ":runQuery", {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "sponsors" }],
        select: {
          fields: ["name", "partnerType", "website", "email", "facebook", "instagram", "linkedin", "description", "painPoint", "aiBriefPain", "aiBriefAt"].map(
            (f) => ({ fieldPath: f }),
          ),
        },
      },
    }),
  });
  if (!q.ok) return 0;
  const docs = ((await q.json()) as { document?: Doc }[]).map((r) => r.document).filter((d): d is Doc => !!d);
  const todo = docs.filter((d) => {
    const at = fromFs(d.fields.aiBriefAt);
    const pain = String(fromFs(d.fields.painPoint) ?? "");
    return !at || String(fromFs(d.fields.aiBriefPain) ?? "") !== pain;
  });
  let done = 0;
  for (const d of todo) {
    if (Date.now() > until - 100_000) break;
    const g = (k: string) => String(fromFs(d.fields[k]) ?? "");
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
      Math.min(Date.now() + 90_000, until - 5_000),
    );
    if (!brief) continue;
    const fields = briefFields(brief, g("painPoint"));
    const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&");
    await fetch(`https://firestore.googleapis.com/v1/${d.name}?${mask}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fields }),
    }).catch(() => undefined);
    done++;
  }
  return done;
}

/**
 * Gives older companies the AI's data check, a few per run, so the whole list gets done slowly
 * without using up the free AI quota that email research needs. Stops at the first failure
 * (usually the quota) and tries again on the next run.
 */
const CHECKS_PER_RUN = 3;
async function backfillDataChecks(token: string, until: number) {
  const q = await fs(token, ":runQuery", {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "sponsors" }],
        select: {
          fields: ["name", "partnerType", "events", "website", "email", "facebook", "instagram", "linkedin", "description", "aiCheckFor", "creditOnly", "penalty", "createdAt"].map(
            (f) => ({ fieldPath: f }),
          ),
        },
      },
    }),
  });
  if (!q.ok) return 0;
  const docs = ((await q.json()) as { document?: Doc }[]).map((r) => r.document).filter((d): d is Doc => !!d);
  const todo = docs
    // never looked at, or looked at with older instructions or older details
    .filter((d) => fromFs(d.fields.creditOnly) !== true && fromFs(d.fields.penalty) !== true && fromFs(d.fields.aiCheckFor) !== aiCheckKey(inputFromFields(d.fields)))
    // newest first: those are the ones the checkers are working on now
    .sort((a, b) => String(fromFs(b.fields.createdAt) ?? "").localeCompare(String(fromFs(a.fields.createdAt) ?? "")));
  let done = 0;
  for (const d of todo.slice(0, CHECKS_PER_RUN)) {
    if (Date.now() > until - 45_000) break;
    const id = d.name.split("/").pop()!;
    const r = await runDataCheck(id, Math.min(Date.now() + 40_000, until - 5_000), token);
    if ("error" in r) break;
    done++;
    await new Promise((r) => setTimeout(r, 4000)); // a pause between calls, kind to the free quota
  }
  return done;
}

export async function GET(req: Request) {
  await connection();
  const runStarted = Date.now();
  if (!authorized(req)) return json({ error: "Not allowed." }, 401);
  if (!serviceAccountReady()) return json({ error: "FIREBASE_ADMIN_* env vars are missing." }, 503);
  if (!mailReady()) return json({ error: "GMAIL_USER / GMAIL_APP_PASSWORD are missing." }, 503);

  const token = await serviceToken();
  const nowIso = new Date().toISOString();
  const q = await fs(token, ":runQuery", {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "scheduledEmails" }],
        where: { fieldFilter: { field: { fieldPath: "sendAt" }, op: "LESS_THAN_OR_EQUAL", value: { timestampValue: nowIso } } },
        orderBy: [{ field: { fieldPath: "sendAt" }, direction: "ASCENDING" }],
        limit: 200,
      },
    }),
  });
  if (!q.ok) return json({ error: `Query failed (${q.status}): ${(await q.text()).slice(0, 200)}` }, 502);
  const due = ((await q.json()) as { document?: Doc }[])
    .map((r) => r.document)
    .filter((d): d is Doc => !!d && fromFs(d.fields.status) === "scheduled")
    .slice(0, PER_RUN);

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const d of due) {
    const id = d.name.split("/").pop()!;
    // Claim it first, so two overlapping runs can't both send it.
    const claim = await patch(token, d.name, { status: "sending" }, d.updateTime);
    if (!claim.ok) continue;

    const f = Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, fromFs(v)])) as Record<string, unknown>;
    const atts = ((f.attachments as { filename: string; url: string }[]) ?? []).filter((a) => blobUrlOk(a.url));
    const sent = await sendFromTeamGmail({
      senderName: String(f.senderName ?? ""),
      senderEmail: String(f.senderEmail ?? ""),
      to: String(f.to ?? ""),
      subject: String(f.subject ?? ""),
      text: String(f.body ?? ""),
      attachments: atts.map((a) => ({ filename: a.filename, path: a.url })),
    });

    if (!sent.ok) {
      await patch(token, d.name, { status: "failed", error: sent.error, failedAt: new Date() });
      results.push({ id, ok: false, error: sent.error });
      continue;
    }

    const now = new Date();
    // Same log as a normal send, so it shows in My emails.
    await fs(token, "/emailLogs", {
      method: "POST",
      body: JSON.stringify({
        fields: fieldsOf({
          senderId: f.senderId,
          senderName: f.senderName,
          to: f.to,
          company: f.company,
          sponsorId: f.sponsorId,
          subject: f.subject,
          body: f.body,
          attachments: atts.map((a) => a.filename),
          reply: "waiting",
          day: cairoDay(now),
          sentAt: now,
          scheduled: true,
        }),
      }),
    }).catch(() => undefined);

    // Mark the sponsor contacted if nobody had reached out yet.
    if (f.sponsorId) {
      const sp = await fs(token, `/sponsors/${encodeURIComponent(String(f.sponsorId))}`);
      if (sp.ok) {
        const doc = (await sp.json()) as Doc;
        if (fromFs(doc.fields.status) === "not_contacted") {
          await fetch(`https://firestore.googleapis.com/v1/${DB}:commit`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              writes: [
                {
                  update: { name: doc.name, fields: fieldsOf({ status: "contacted", updatedAt: now }) },
                  updateMask: { fieldPaths: ["status", "updatedAt"] },
                  updateTransforms: [
                    {
                      fieldPath: "statusHistory",
                      appendMissingElements: { values: [fieldsOf({ x: { status: "contacted", by: f.senderId, at: now } }).x] },
                    },
                  ],
                },
              ],
            }),
          }).catch(() => undefined);
        }
      }
    }

    await patch(token, d.name, { status: "sent", sentAt: now, messageId: sent.messageId });
    results.push({ id, ok: true });
  }

  // Keep the HR summary (counts and points only) up to date.
  const hr = await saveHrStats(token).then(() => true).catch(() => false);

  // Use the rest of the run to prepare company research for future emails.
  const analyzed = await backfillBriefs(token, runStarted + 270_000).catch(() => 0);

  // Then, with the time left, the AI data check for older companies.
  const dataChecked = await backfillDataChecks(token, runStarted + 270_000).catch(() => 0);

  return json({ checked: due.length, sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok), analyzed, dataChecked, hr });
}
